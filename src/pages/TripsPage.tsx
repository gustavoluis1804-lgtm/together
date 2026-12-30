import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, CalendarRange, MapPin, Plane, Plus, Search, Wallet } from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import {
  EmptyState, Field, Modal, PhotoUpload, PlaceSearchInput, SectionTitle,
  btnVariant, chipCls, glassPillCls, inputCls,
} from '../components/ui'
import type { Trip } from '../lib/types'
import { brl, daysUntil, fmtDateShort, parseMoneyToCents } from '../lib/format'
import { cn } from '../lib/cn'

const STATUS_LABELS: Record<Trip['status'], string> = {
  planned: 'Planejada', active: 'Em andamento', done: 'Concluída', cancelled: 'Cancelada',
}

function tripDurationLabel(trip: Trip): string {
  if (trip.starts_at && trip.ends_at) {
    const days = Math.max(1, daysUntil(trip.ends_at) - daysUntil(trip.starts_at) + 1)
    const nights = Math.max(0, days - 1)
    return `${days} ${days === 1 ? 'dia' : 'dias'} • ${nights} ${nights === 1 ? 'noite' : 'noites'}`
  }
  if (trip.starts_at) {
    const d = daysUntil(trip.starts_at)
    if (d > 0) return `faltam ${d} dias`
    if (d === 0) return 'começa hoje'
  }
  return 'datas a definir'
}

export function moneyInput(cents: number): string {
  return cents ? (cents / 100).toFixed(2).replace('.', ',') : ''
}

interface FormState {
  name: string; description: string; destination: string
  lat: number | null; lng: number | null
  startsAt: string; endsAt: string; budget: string
  coverUrl: string | null; status: Trip['status']
}

const emptyForm = (): FormState => ({
  name: '', description: '', destination: '', lat: null, lng: null,
  startsAt: '', endsAt: '', budget: '', coverUrl: null, status: 'planned',
})

export function TripFormModal({
  open, onClose, initial, onSaved,
}: {
  open: boolean
  onClose: () => void
  initial: Trip | null
  onSaved: () => void | Promise<void>
}) {
  const { db, toast, partner } = useApp()
  const [form, setForm] = useState<FormState>(emptyForm())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm(
      initial
        ? {
            name: initial.name, description: initial.description ?? '',
            destination: initial.destination ?? '', lat: initial.lat, lng: initial.lng,
            startsAt: initial.starts_at ?? '', endsAt: initial.ends_at ?? '',
            budget: moneyInput(initial.budget_cents), coverUrl: initial.cover_url,
            status: initial.status,
          }
        : emptyForm()
    )
  }, [open, initial])

  const save = async () => {
    if (!form.name.trim()) { toast('Dê um nome à viagem.', 'error'); return }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        destination: form.destination.trim() || null,
        lat: form.lat, lng: form.lng,
        starts_at: form.startsAt || null,
        ends_at: form.endsAt || null,
        budget_cents: parseMoneyToCents(form.budget),
        cover_url: form.coverUrl,
        status: form.status,
      }
      if (initial) {
        await db.update('trips', initial.id, payload)
        toast('Viagem atualizada.')
      } else {
        await db.insert('trips', payload)
        toast('Viagem criada. Boa preparação!')
        if (partner) {
          try {
            await db.notifyPartner('trip', 'Nova viagem planejada', `“${form.name.trim()}” entrou no roteiro de vocês.`, '/viagens')
          } catch {
            toast('Viagem salva, mas não foi possível notificar seu parceiro.', 'info')
          }
        }
      }
      await onSaved()
      onClose()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Editar viagem' : 'Nova viagem'} wide>
      <div className="space-y-4">
        <PhotoUpload value={form.coverUrl} onChange={(u) => setForm({ ...form, coverUrl: u })} label="Foto de capa" />
        <Field label="Nome da viagem">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Gramado & Canela" className={inputCls} autoFocus />
        </Field>
        <Field label="Destino">
          <PlaceSearchInput
            value={form.destination}
            onChange={(v) => setForm({ ...form, destination: v })}
            onSelect={(p) => setForm((f) => ({ ...f, destination: p.address, lat: p.lat, lng: p.lng }))}
            placeholder="Cidade ou endereço do destino…"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Início">
            <input type="date" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Término">
            <input type="date" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Status">
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Trip['status'] })} className={inputCls}>
              {(Object.keys(STATUS_LABELS) as Trip['status'][]).map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Orçamento previsto (R$)" hint="Ex.: 4500,00">
          <input inputMode="decimal" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="0,00" className={inputCls} />
        </Field>
        <Field label="Descrição">
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="O que torna esta viagem especial?" className={inputCls} />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className={btnVariant('ghost')}>Cancelar</button>
          <button onClick={() => void save()} disabled={saving} className={btnVariant('primary')}>
            {saving ? 'Salvando…' : initial ? 'Salvar alterações' : 'Criar viagem'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default function TripsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { rows: trips, loading, error, refresh } = useTable('trips')
  const { rows: outings } = useTable('outings')
  const { rows: expenses } = useTable('expenses')
  const [modalOpen, setModalOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | Trip['status']>('all')
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (searchParams.get('novo') === '1') {
      setModalOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const stats = useMemo(() => {
    const map = new Map<string, { outingCount: number; spent: number }>()
    for (const t of trips) {
      const myOutings = outings.filter((o) => o.trip_id === t.id)
      const outingIds = new Set(myOutings.map((o) => o.id))
      const spent = expenses
        .filter((e) => e.trip_id === t.id || (e.outing_id && outingIds.has(e.outing_id)))
        .reduce((a, e) => a + e.amount_cents, 0)
      map.set(t.id, { outingCount: myOutings.length, spent })
    }
    return map
  }, [trips, outings, expenses])

  const visible = trips
    .filter((t) => filter === 'all' || t.status === filter)
    .filter((t) =>
      !query.trim() ||
      `${t.name} ${t.destination ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())
    )
    .sort((a, b) => String(a.starts_at ?? '9999').localeCompare(String(b.starts_at ?? '9999')))

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Viagens"
        subtitle="Escapadas e grandes roteiros, com passeios e orçamento juntos."
        action={
          <button onClick={() => setModalOpen(true)} className={btnVariant('primary')}>
            <Plus className="h-4 w-4" /> Nova viagem
          </button>
        }
      />

      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] p-1.5 pl-4 backdrop-blur transition focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/15 sm:max-w-xl">
        <Search className="h-5 w-5 shrink-0 text-accent" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar destino ou viagem…"
          className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-500"
          aria-label="Buscar viagens"
        />
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {([
          ['all', 'Todas'],
          ['planned', 'Planejadas'],
          ['active', 'Em andamento'],
          ['done', 'Concluídas'],
        ] as const).map(([v, label]) => (
          <button
            key={v}
            onClick={() => setFilter(v)}
            className={chipCls(filter === v)}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <div role="alert" className="rounded-2xl border border-danger/30 bg-danger/10 p-4 text-sm text-red-200">
          <p>Não foi possível carregar as viagens: {error}</p>
          <button onClick={() => void refresh()} className={cn(btnVariant('ghost'), 'mt-2')}>Tentar novamente</button>
        </div>
      ) : loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="skeleton h-[340px] rounded-[30px]" />)}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Plane className="h-7 w-7" />}
          title="Nenhuma viagem ainda"
          description="Escolha o destino, marque as datas e defina o orçamento. Os passeios da viagem ficam organizados dentro dela."
        >
          <button onClick={() => setModalOpen(true)} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Planejar primeira viagem</button>
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((trip, i) => {
            const s = stats.get(trip.id) ?? { outingCount: 0, spent: 0 }
            const tomorrow = trip.starts_at ? daysUntil(trip.starts_at) : null
            return (
              <motion.button
                key={trip.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                onClick={() => navigate(`/viagens/${trip.id}`)}
                className="group relative overflow-hidden rounded-[30px] border border-white/10 bg-surface text-left shadow-[0_24px_60px_rgba(0,0,0,0.45)] transition hover:border-accent/40"
              >
                <img
                  src={trip.cover_url ?? 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=1400&auto=format&fit=crop'}
                  alt="" className="h-[340px] w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/25 to-black/5" />
                <span className={cn(glassPillCls, 'absolute left-4 top-4')}>
                  {tripDurationLabel(trip)}
                </span>
                {tomorrow !== null && tomorrow >= 0 && (
                  <span className="absolute right-4 top-4 rounded-full bg-gradient-to-r from-accent to-accentsoft px-3 py-1.5 text-[11px] font-extrabold text-[#06101f] shadow-lg">
                    faltam {tomorrow}d
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <span className={cn(glassPillCls, 'mb-2 px-2.5 py-1')}>
                    {STATUS_LABELS[trip.status]}
                  </span>
                  <h3 className="line-clamp-1 text-xl font-extrabold tracking-tight text-white">{trip.name}</h3>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
                    <MapPin className="h-4 w-4 shrink-0 text-accent" /> <span className="truncate">{trip.destination ?? 'Destino a definir'}</span>
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                    <CalendarRange className="h-3.5 w-3.5" />
                    {trip.starts_at ? `${fmtDateShort(trip.starts_at)}${trip.ends_at ? ` → ${fmtDateShort(trip.ends_at)}` : ''}` : 'Datas a definir'}
                    <span className="text-slate-500">• {s.outingCount} {s.outingCount === 1 ? 'passeio' : 'passeios'}</span>
                  </p>

                  <div className="mt-3.5 flex items-center justify-between gap-2 rounded-full border border-white/12 bg-black/45 p-1.5 backdrop-blur-xl">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/10">
                      <Wallet className="h-4.5 w-4.5" />
                    </span>
                    <span className="min-w-0 flex-1 text-center">
                      <span className="block truncate text-sm font-extrabold text-white">
                        {brl(s.spent)} <span className="font-medium text-slate-400">de {brl(trip.budget_cents)}</span>
                      </span>
                      <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-slate-500">gasto • orçamento</span>
                    </span>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accentsoft text-[#06101f] shadow-[0_10px_24px_rgba(169,199,255,0.35)]">
                      <ArrowRight className="h-5 w-5" />
                    </span>
                  </div>

                  {trip.budget_cents > 0 && (
                    <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/15">
                      <div
                        className={cn('h-full rounded-full transition-all', s.spent > trip.budget_cents ? 'bg-danger' : 'bg-accent')}
                        style={{ width: `${Math.min(100, (s.spent / trip.budget_cents) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              </motion.button>
            )
          })}
        </div>
      )}

      <TripFormModal open={modalOpen} onClose={() => setModalOpen(false)} initial={null} onSaved={refresh} />
    </div>
  )
}
