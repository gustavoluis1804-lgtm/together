import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { BellRing, CalendarHeart, Pencil, Plus, Repeat, Trash2 } from 'lucide-react'
import { useApp, useNow, useTable } from '../contexts/AppContext'
import {
  ConfirmDialog, EmptyState, Field, Modal, SectionTitle, btnVariant, inputCls,
} from '../components/ui'
import type { SpecialDate } from '../lib/types'
import { countdownTo, fmtDate, nextOccurrence } from '../lib/format'
import { cn } from '../lib/cn'

interface FormState {
  name: string
  date: string
  yearly: boolean
  notes: string
  reminderDays: number
}

const emptyForm = (): FormState => ({ name: '', date: '', yearly: true, notes: '', reminderDays: 1 })

function daysLabel(days: number): string {
  if (days === 0) return 'é hoje!'
  if (days === 1) return 'amanhã'
  return `em ${days} dias`
}

export default function SpecialDatesPage() {
  const { db, toast } = useApp()
  const { rows: dates, loading } = useTable('special_dates')
  const now = useNow(30000)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SpecialDate | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [deleting, setDeleting] = useState<SpecialDate | null>(null)

  const enriched = useMemo(
    () =>
      dates
        .map((d) => {
          const next = nextOccurrence(d.date, d.yearly, now)
          const cd = countdownTo(next.toISOString(), now)
          return { item: d, next, days: cd.days, isToday: cd.days === 0 && !cd.isPast }
        })
        .sort((a, b) => a.next.getTime() - b.next.getTime()),
    [dates, now]
  )

  const openNew = () => { setEditing(null); setForm(emptyForm()); setModalOpen(true) }

  const openEdit = (d: SpecialDate) => {
    setEditing(d)
    setForm({
      name: d.name, date: d.date.slice(0, 10), yearly: d.yearly,
      notes: d.notes ?? '', reminderDays: d.reminder_days,
    })
    setModalOpen(true)
  }

  const save = async () => {
    if (!form.name.trim()) { toast('Dê um nome à data especial.', 'error'); return }
    if (!form.date) { toast('Escolha a data.', 'error'); return }
    const payload: Record<string, unknown> = {
      name: form.name.trim(), date: form.date, yearly: form.yearly,
      notes: form.notes.trim() || null, reminder_days: form.reminderDays,
    }
    try {
      if (editing) {
        await db.update('special_dates', editing.id, payload)
        toast('Data especial atualizada.')
      } else {
        await db.insert('special_dates', payload)
        toast('Data especial salva. A contagem já começou!')
      }
      setModalOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error')
    }
  }

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Datas especiais"
        subtitle="Aniversários, comemorações e os dias que merecem contagem regressiva."
        action={<button onClick={openNew} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Nova data</button>}
      />

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-44 rounded-3xl" />)}</div>
      ) : enriched.length === 0 ? (
        <EmptyState
          icon={<CalendarHeart className="h-7 w-7" />}
          title="Nenhuma data especial ainda"
          description="Cadastre o aniversário do primeiro encontro, aniversários da família e comemorações. O Together conta os dias e lembra vocês."
        >
          <button onClick={openNew} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Cadastrar data</button>
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {enriched.map(({ item, next, days, isToday }, i) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className={cn(
                'relative overflow-hidden rounded-3xl border bg-surface p-5 shadow-xl shadow-black/20',
                isToday ? 'border-pink-400/60' : 'border-line'
              )}
            >
              <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-pink-500/15 blur-3xl" />
              <div className="relative flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">{item.name}</h3>
                  <p className="text-sm text-mut">{fmtDate(next.toISOString())}</p>
                </div>
                <span className="flex gap-1">
                  <button onClick={() => openEdit(item)} className="rounded-lg p-1.5 text-mut transition hover:bg-white/10 hover:text-white" aria-label="Editar data especial">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => setDeleting(item)} className="rounded-lg p-1.5 text-mut transition hover:bg-danger/15 hover:text-red-300" aria-label="Excluir data especial">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </span>
              </div>

              <p className={cn('mt-4 text-3xl font-extrabold', isToday ? 'text-pink-300' : 'text-white')}>
                {days === 0 ? 'Hoje! 🎉' : days}
                {days > 0 && <span className="ml-1.5 text-sm font-semibold text-mut">{days === 1 ? 'dia' : 'dias'}</span>}
              </p>
              <p className="text-sm text-mut">{isToday ? 'Aproveitem o dia de vocês!' : `Faltam ${daysLabel(days)}`}</p>

              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3.5">
                {item.yearly && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface2 px-2.5 py-1 text-[11px] font-semibold text-slate-300 ring-1 ring-line">
                    <Repeat className="h-3 w-3 text-primary" /> Repete todo ano
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-surface2 px-2.5 py-1 text-[11px] font-semibold text-slate-300 ring-1 ring-line">
                  <BellRing className="h-3 w-3 text-warning" /> Lembrete {item.reminder_days === 0 ? 'no dia' : item.reminder_days === 1 ? '1 dia antes' : `${item.reminder_days} dias antes`}
                </span>
              </div>
              {item.notes && <p className="mt-3 text-sm text-slate-400">{item.notes}</p>}
            </motion.article>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar data especial' : 'Nova data especial'}>
        <div className="space-y-4">
          <Field label="Nome">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Nosso primeiro encontro" className={inputCls} autoFocus />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Data">
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Lembrete">
              <select value={form.reminderDays} onChange={(e) => setForm({ ...form, reminderDays: Number(e.target.value) })} className={inputCls}>
                <option value={0}>No dia</option>
                <option value={1}>1 dia antes</option>
                <option value={3}>3 dias antes</option>
                <option value={7}>7 dias antes</option>
                <option value={15}>15 dias antes</option>
              </select>
            </Field>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-200">
            <input type="checkbox" checked={form.yearly} onChange={(e) => setForm({ ...form, yearly: e.target.checked })} className="h-4.5 w-4.5 rounded accent-[#3985F5]" />
            Repete todos os anos (contagem automática)
          </label>
          <Field label="Observações">
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} placeholder="Como vocês querem comemorar?" className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <button onClick={() => setModalOpen(false)} className={btnVariant('ghost')}>Cancelar</button>
            <button onClick={() => void save()} className={btnVariant('primary')}>{editing ? 'Salvar alterações' : 'Salvar data'}</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Excluir data especial"
        description={`“${deleting?.name}” sairá das datas especiais do casal.`}
        confirmLabel="Excluir data"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) void db.remove('special_dates', deleting.id).then(() => toast('Data excluída.'))
          setDeleting(null)
        }}
      />
    </div>
  )
}
