import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  CalendarDays, ChevronLeft, ChevronRight, Clock, List, MapPin,
  Pencil, Plus, Trash2,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import {
  ConfirmDialog, EmptyState, Field, Modal, PlaceSearchInput, SectionTitle,
  btnVariant, inputCls, labelCls,
} from '../components/ui'
import type { EventItem, Recurrence } from '../lib/types'
import {
  EVENT_CATEGORIES, MONTH_LABELS, WEEKDAY_LABELS, expandEvents, monthGrid,
} from '../lib/calendar'
import {
  fmtDate, fmtDateTime, fromDateTimeLocalValue, toDateInputValue,
  toDateTimeLocalValue,
} from '../lib/format'
import { cn } from '../lib/cn'

type View = 'month' | 'week' | 'list'

const RECURRENCE_LABELS: Record<Recurrence, string> = {
  none: 'Não se repete',
  weekly: 'Semanalmente',
  monthly: 'Mensalmente',
  yearly: 'Anualmente',
}

const STATUS_LABELS: Record<EventItem['status'], string> = {
  planned: 'Planejado',
  confirmed: 'Confirmado',
  done: 'Realizado',
  cancelled: 'Cancelado',
}

interface FormState {
  title: string
  description: string
  category: EventItem['category']
  color: string
  startsAt: string
  endsAt: string
  location: string
  lat: number | null
  lng: number | null
  status: EventItem['status']
  recurrence: Recurrence
  recurrenceUntil: string
  reminderMinutes: number
}

function emptyForm(): FormState {
  const d = new Date()
  d.setHours(19, 0, 0, 0)
  return {
    title: '', description: '', category: 'encontro', color: '#3985F5',
    startsAt: toDateTimeLocalValue(d.toISOString()), endsAt: '',
    location: '', lat: null, lng: null, status: 'planned',
    recurrence: 'none', recurrenceUntil: '', reminderMinutes: 60,
  }
}

function formFromEvent(ev: EventItem): FormState {
  return {
    title: ev.title,
    description: ev.description ?? '',
    category: ev.category,
    color: ev.color,
    startsAt: toDateTimeLocalValue(ev.starts_at),
    endsAt: toDateTimeLocalValue(ev.ends_at),
    location: ev.location ?? '',
    lat: ev.lat, lng: ev.lng,
    status: ev.status,
    recurrence: ev.recurrence,
    recurrenceUntil: ev.recurrence_until ? ev.recurrence_until.slice(0, 10) : '',
    reminderMinutes: ev.reminder_minutes,
  }
}

export default function CalendarPage() {
  const { db, toast, partner } = useApp()
  const { rows: events, loading } = useTable('events')
  const [searchParams, setSearchParams] = useSearchParams()

  const [view, setView] = useState<View>('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [selectedDay, setSelectedDay] = useState<Date>(() => new Date())
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<EventItem | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<EventItem | null>(null)

  useEffect(() => {
    if (searchParams.get('novo') === '1') {
      setEditing(null)
      setForm(emptyForm())
      setModalOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const range = useMemo(() => {
    if (view === 'month') {
      const grid = monthGrid(cursor.getFullYear(), cursor.getMonth())
      return { start: grid[0], end: grid[41] }
    }
    if (view === 'week') {
      const day = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate())
      const monday = new Date(day)
      monday.setDate(day.getDate() - ((day.getDay() + 6) % 7))
      const sunday = new Date(monday)
      sunday.setDate(monday.getDate() + 6)
      return { start: monday, end: sunday }
    }
    const end = new Date(cursor)
    end.setFullYear(end.getFullYear() + 1, end.getMonth() + 1)
    return { start: new Date(), end }
  }, [view, cursor])

  const occurrences = useMemo(
    () => expandEvents(events, range.start, range.end),
    [events, range]
  )

  const byDay = useMemo(() => {
    const map = new Map<string, typeof occurrences>()
    for (const o of occurrences) {
      const k = `${o.date.getFullYear()}-${o.date.getMonth()}-${o.date.getDate()}`
      map.set(k, [...(map.get(k) ?? []), o])
    }
    return map
  }, [occurrences])

  const move = (dir: number) => {
    const d = new Date(cursor)
    if (view === 'month') d.setMonth(d.getMonth() + dir)
    else if (view === 'week') d.setDate(d.getDate() + 7 * dir)
    else d.setMonth(d.getMonth() + dir)
    setCursor(d)
  }

  const periodLabel =
    view === 'month'
      ? `${MONTH_LABELS[cursor.getMonth()]} de ${cursor.getFullYear()}`
      : view === 'week'
        ? `${fmtDate(range.start.toISOString())} → ${fmtDate(range.end.toISOString())}`
        : 'Próximos 12 meses'

  const openNew = () => {
    setEditing(null)
    setForm(emptyForm())
    setModalOpen(true)
  }

  const openEdit = (ev: EventItem) => {
    setEditing(ev)
    setForm(formFromEvent(ev))
    setModalOpen(true)
  }

  const save = async () => {
    if (!form.title.trim()) { toast('Dê um nome ao evento.', 'error'); return }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        category: form.category,
        color: form.color,
        starts_at: fromDateTimeLocalValue(form.startsAt),
        ends_at: fromDateTimeLocalValue(form.endsAt),
        location: form.location.trim() || null,
        lat: form.lat, lng: form.lng,
        status: form.status,
        recurrence: form.recurrence,
        recurrence_until: form.recurrenceUntil || null,
        reminder_minutes: form.reminderMinutes,
      }
      if (editing) {
        await db.update('events', editing.id, payload)
        toast('Evento atualizado.')
      } else {
        await db.insert('events', payload)
        toast('Evento criado.')
        if (partner) {
          await db.notifyPartner('event', 'Novo evento no calendário', `“${form.title.trim()}” foi adicionado por vocês.`, '/calendario')
        }
      }
      setModalOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const doDelete = async () => {
    if (!confirmDelete) return
    try {
      await db.remove('events', confirmDelete.id)
      toast('Evento excluído.')
    } catch {
      toast('Não foi possível excluir.', 'error')
    } finally {
      setConfirmDelete(null)
    }
  }

  const selectedOccurrences =
    byDay.get(`${selectedDay.getFullYear()}-${selectedDay.getMonth()}-${selectedDay.getDate()}`) ?? []

  const todayKey = `${new Date().getFullYear()}-${new Date().getMonth()}-${new Date().getDate()}`

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Calendário"
        subtitle="Todos os planos de vocês dois, em um só lugar."
        action={
          <button onClick={openNew} className={btnVariant('primary')}>
            <Plus className="h-4 w-4" /> Novo evento
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-2xl border border-line bg-surface p-1">
          <button onClick={() => move(-1)} className="rounded-xl p-2 text-mut transition hover:bg-white/10 hover:text-white" aria-label="Período anterior">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={() => { setCursor(new Date()); setSelectedDay(new Date()) }}
            className="px-2 text-sm font-semibold text-white hover:text-primary"
          >
            Hoje
          </button>
          <button onClick={() => move(1)} className="rounded-xl p-2 text-mut transition hover:bg-white/10 hover:text-white" aria-label="Próximo período">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        <p className="text-base font-bold text-white sm:text-lg">{periodLabel}</p>

        <div className="ml-auto flex rounded-2xl border border-line bg-surface p-1">
          {([
            { v: 'month' as View, icon: CalendarDays, label: 'Mês' },
            { v: 'week' as View, icon: Clock, label: 'Semana' },
            { v: 'list' as View, icon: List, label: 'Lista' },
          ]).map((t) => (
            <button
              key={t.v}
              onClick={() => setView(t.v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition',
                view === t.v ? 'bg-primary text-white shadow' : 'text-mut hover:text-white'
              )}
            >
              <t.icon className="h-4 w-4" />
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="skeleton h-96 rounded-3xl" />
      ) : view === 'month' ? (
        <div className="overflow-hidden rounded-3xl border border-line bg-surface">
          <div className="grid grid-cols-7 border-b border-line bg-surface2/60">
            {WEEKDAY_LABELS.map((d) => (
              <p key={d} className="px-2 py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-mut">{d}</p>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthGrid(cursor.getFullYear(), cursor.getMonth()).map((day, idx) => {
              const k = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
              const occs = byDay.get(k) ?? []
              const inMonth = day.getMonth() === cursor.getMonth()
              const isSelected =
                day.getDate() === selectedDay.getDate() &&
                day.getMonth() === selectedDay.getMonth() &&
                day.getFullYear() === selectedDay.getFullYear()
              return (
                <button
                  key={k}
                  onClick={() => setSelectedDay(day)}
                  className={cn(
                    'min-h-[76px] border-b border-r border-line/60 p-1.5 text-left align-top transition hover:bg-white/[0.03] sm:min-h-[96px] sm:p-2',
                    (idx + 1) % 7 === 0 && 'border-r-0',
                    !inMonth && 'opacity-35',
                    isSelected && 'bg-primary/[0.07]'
                  )}
                >
                  <span className={cn(
                    'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-bold',
                    k === todayKey ? 'bg-primary text-white' : 'text-slate-200'
                  )}>
                    {day.getDate()}
                  </span>
                  <span className="mt-1 hidden space-y-1 sm:block">
                    {occs.slice(0, 3).map((o) => (
                      <span
                        key={o.key}
                        className="block truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white"
                        style={{ background: o.event.color + 'cc' }}
                      >
                        {o.event.title}
                      </span>
                    ))}
                    {occs.length > 3 && <span className="block px-1 text-[10px] text-mut">+{occs.length - 3} mais</span>}
                  </span>
                  <span className="mt-1 flex gap-1 px-0.5 sm:hidden">
                    {occs.slice(0, 3).map((o) => (
                      <span key={o.key} className="h-1.5 w-1.5 rounded-full" style={{ background: o.event.color }} />
                    ))}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ) : view === 'week' ? (
        <div className="grid gap-3 md:grid-cols-7">
          {Array.from({ length: 7 }).map((_, i) => {
            const day = new Date(range.start)
            day.setDate(range.start.getDate() + i)
            const k = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
            const occs = byDay.get(k) ?? []
            return (
              <div key={k} className={cn('rounded-3xl border border-line bg-surface p-3', k === todayKey && 'border-primary/50')}>
                <p className="text-center text-[11px] font-bold uppercase text-mut">
                  {WEEKDAY_LABELS[i]} • <span className={k === todayKey ? 'text-primary' : 'text-white'}>{day.getDate()}</span>
                </p>
                <div className="mt-3 space-y-2">
                  {occs.map((o) => (
                    <button
                      key={o.key}
                      onClick={() => openEdit(o.event)}
                      className="block w-full rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-white transition hover:brightness-125"
                      style={{ background: o.event.color + 'b3' }}
                    >
                      {o.event.title}
                      <span className="block font-normal opacity-90">{fmtDateTime(o.date.toISOString()).split('•')[1]?.trim()}</span>
                    </button>
                  ))}
                  {occs.length === 0 && <p className="py-3 text-center text-[11px] text-slate-600">—</p>}
                </div>
              </div>
            )
          })}
        </div>
      ) : occurrences.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-7 w-7" />}
          title="Nenhum evento por aqui"
          description="Crie o primeiro compromisso de vocês: viagem, passeio, encontro ou data especial."
        >
          <button onClick={openNew} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Criar evento</button>
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {occurrences.map((o) => (
            <button
              key={o.key}
              onClick={() => openEdit(o.event)}
              className="flex w-full items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-3 text-left transition hover:border-primary/40 hover:bg-surface2"
            >
              <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: o.event.color }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-white">{o.event.title}</span>
                <span className="block text-xs text-mut">
                  {fmtDateTime(o.date.toISOString())}
                  {o.event.location ? ` • ${o.event.location}` : ''}
                  {o.event.recurrence !== 'none' ? ` • ${RECURRENCE_LABELS[o.event.recurrence]}` : ''}
                </span>
              </span>
              <span className="hidden rounded-full bg-surface2 px-2.5 py-1 text-[11px] font-semibold text-slate-300 ring-1 ring-line sm:inline">
                {STATUS_LABELS[o.event.status]}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Dia selecionado (visão mensal) */}
      {view === 'month' && !loading && (
        <div className="rounded-3xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold text-white">{fmtDate(selectedDay.toISOString())}</h3>
            <button
              onClick={() => {
                setEditing(null)
                const f = emptyForm()
                f.startsAt = toDateTimeLocalValue(new Date(selectedDay.getFullYear(), selectedDay.getMonth(), selectedDay.getDate(), 19, 0).toISOString())
                setForm(f)
                setModalOpen(true)
              }}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              <Plus className="h-4 w-4" /> Adicionar neste dia
            </button>
          </div>
          {selectedOccurrences.length === 0 ? (
            <p className="py-2 text-sm text-mut">Nenhum compromisso neste dia. Que tal planejar algo especial?</p>
          ) : (
            <ul className="space-y-2">
              {selectedOccurrences.map((o) => (
                <li key={o.key} className="flex items-center gap-3 rounded-2xl bg-surface2 px-4 py-3">
                  <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: o.event.color }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">{o.event.title}</p>
                    <p className="text-xs text-mut">
                      {fmtDateTime(o.date.toISOString())}
                      {o.event.location ? ` • ${o.event.location}` : ''}
                    </p>
                  </div>
                  <button onClick={() => openEdit(o.event)} className="rounded-lg p-2 text-mut transition hover:bg-white/10 hover:text-white" aria-label="Editar evento">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => setConfirmDelete(o.event)} className="rounded-lg p-2 text-mut transition hover:bg-danger/15 hover:text-red-300" aria-label="Excluir evento">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Modal criar/editar */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar evento' : 'Novo evento'} wide>
        <div className="space-y-4">
          <Field label="Nome do evento">
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Jantar de aniversário" className={inputCls} autoFocus />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria">
              <select value={form.category} onChange={(e) => {
                const cat = e.target.value as EventItem['category']
                setForm({ ...form, category: cat, color: EVENT_CATEGORIES.find((c) => c.value === cat)?.color ?? form.color })
              }} className={inputCls}>
                {EVENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
            <Field label="Status">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as EventItem['status'] })} className={inputCls}>
                {(Object.keys(STATUS_LABELS) as EventItem['status'][]).map((s) => (
                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                ))}
              </select>
            </Field>
          </div>

          <div>
            <span className={labelCls}>Cor do evento</span>
            <div className="flex flex-wrap gap-2">
              {EVENT_CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => setForm({ ...form, color: c.color })}
                  className={cn('h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-surface transition', form.color === c.color ? 'ring-white' : 'ring-transparent hover:ring-white/40')}
                  style={{ background: c.color }}
                />
              ))}
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="h-8 w-10 cursor-pointer rounded-lg border border-line bg-surface2"
                title="Cor personalizada"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Início">
              <input type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Término (opcional)">
              <input type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} className={inputCls} />
            </Field>
          </div>

          <Field label="Local">
            <PlaceSearchInput
              value={form.location}
              onChange={(v) => setForm({ ...form, location: v })}
              onSelect={(p) => setForm((f) => ({ ...f, location: p.address, lat: p.lat, lng: p.lng }))}
              placeholder="Buscar endereço ou lugar…"
            />
          </Field>
          {form.lat !== null && form.lng !== null && (
            <p className="flex items-center gap-1.5 text-xs text-mut"><MapPin className="h-3.5 w-3.5 text-primary" /> {form.lat.toFixed(5)}, {form.lng.toFixed(5)}</p>
          )}

          <Field label="Descrição">
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="Detalhes, observações, o que levar…" className={inputCls} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Repetição">
              <select value={form.recurrence} onChange={(e) => setForm({ ...form, recurrence: e.target.value as Recurrence })} className={inputCls}>
                {(Object.keys(RECURRENCE_LABELS) as Recurrence[]).map((r) => (
                  <option key={r} value={r}>{RECURRENCE_LABELS[r]}</option>
                ))}
              </select>
            </Field>
            {form.recurrence !== 'none' && (
              <Field label="Repetir até">
                <input type="date" value={form.recurrenceUntil} onChange={(e) => setForm({ ...form, recurrenceUntil: e.target.value })} className={inputCls} />
              </Field>
            )}
            <Field label="Lembrete antes">
              <select value={form.reminderMinutes} onChange={(e) => setForm({ ...form, reminderMinutes: Number(e.target.value) })} className={inputCls}>
                <option value={0}>Sem lembrete</option>
                <option value={15}>15 minutos</option>
                <option value={60}>1 hora</option>
                <option value={180}>3 horas</option>
                <option value={1440}>1 dia</option>
                <option value={4320}>3 dias</option>
              </select>
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {editing && (
              <button type="button" onClick={() => { setModalOpen(false); setConfirmDelete(editing) }} className={btnVariant('danger')}>
                <Trash2 className="h-4 w-4" /> Excluir
              </button>
            )}
            <div className="ml-auto flex gap-2">
              <button onClick={() => setModalOpen(false)} className={btnVariant('ghost')}>Cancelar</button>
              <motion.button whileTap={{ scale: 0.97 }} onClick={() => void save()} disabled={saving} className={btnVariant('primary')}>
                {saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Criar evento'}
              </motion.button>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            {toDateInputValue(new Date()) === toDateInputValue(new Date()) && 'Dica: eventos recorrentes aparecem automaticamente nos próximos meses.'}
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Excluir evento"
        description={`“${confirmDelete?.title}” será removido do calendário compartilhado. Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir evento"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void doDelete()}
      />
    </div>
  )
}
