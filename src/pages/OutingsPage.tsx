import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, CalendarClock, Footprints, MapPin, Plus, Search, Wallet } from 'lucide-react'
import { useTable } from '../contexts/AppContext'
import { OutingFormModal, OUTING_STATUS_LABELS } from '../components/OutingForm'
import { EmptyState, SectionTitle, btnVariant, chipCls, glassPillCls } from '../components/ui'
import { brl, daysUntil, fmtDateShort } from '../lib/format'
import { cn } from '../lib/cn'

export default function OutingsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { rows: outings, loading } = useTable('outings')
  const { rows: trips } = useTable('trips')
  const { rows: expenses } = useTable('expenses')
  const [modalOpen, setModalOpen] = useState(false)
  const [presetTrip, setPresetTrip] = useState('')
  const [query, setQuery] = useState('')
  const [tripFilter, setTripFilter] = useState<string>('all')

  useEffect(() => {
    if (searchParams.get('novo') === '1') {
      setPresetTrip(searchParams.get('viagem') ?? '')
      setModalOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const tripName = (id: string | null) => trips.find((t) => t.id === id)?.name

  const spentByOuting = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of expenses) {
      if (e.outing_id) map.set(e.outing_id, (map.get(e.outing_id) ?? 0) + e.amount_cents)
    }
    return map
  }, [expenses])

  const visible = outings
    .filter((o) => tripFilter === 'all' || o.trip_id === tripFilter)
    .filter((o) =>
      !query.trim() ||
      o.name.toLowerCase().includes(query.toLowerCase()) ||
      (o.address ?? '').toLowerCase().includes(query.toLowerCase())
    )
    .sort((a, b) => String(a.starts_at ?? '9999').localeCompare(String(b.starts_at ?? '9999')))

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Passeios"
        subtitle="Jantares, trilhas, museus e tudo que vocês vão viver juntos."
        action={
          <button onClick={() => { setPresetTrip(''); setModalOpen(true) }} className={btnVariant('primary')}>
            <Plus className="h-4 w-4" /> Novo passeio
          </button>
        }
      />

      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] p-1.5 pl-4 backdrop-blur transition focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/15 sm:max-w-xl">
        <Search className="h-5 w-5 shrink-0 text-accent" />
        <input
          value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar passeio ou lugar…"
          className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-500"
          aria-label="Buscar passeios"
        />
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <button onClick={() => setTripFilter('all')} className={chipCls(tripFilter === 'all')}>
          Todos
        </button>
        {trips.map((t) => (
          <button
            key={t.id}
            onClick={() => setTripFilter(t.id)}
            className={chipCls(tripFilter === t.id)}
          >
            {t.name}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="skeleton h-[320px] rounded-[30px]" />)}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Footprints className="h-7 w-7" />}
          title="Nenhum passeio encontrado"
          description="Crie passeios para planejar cada dia: horário, endereço no mapa, atividades, checklist e orçamento."
        >
          <button onClick={() => setModalOpen(true)} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Criar passeio</button>
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((o, i) => {
            const spent = spentByOuting.get(o.id) ?? 0
            const inDays = o.starts_at ? daysUntil(o.starts_at) : null
            return (
              <motion.button
                key={o.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => navigate(`/passeios/${o.id}`)}
                className="group relative overflow-hidden rounded-[30px] border border-white/10 bg-surface text-left shadow-[0_24px_60px_rgba(0,0,0,0.45)] transition hover:border-accent/40"
              >
                <img
                  src={o.cover_url ?? 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=1400&auto=format&fit=crop'}
                  alt="" className="h-[320px] w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/25 to-black/5" />
                <span className={cn(glassPillCls, 'absolute left-4 top-4')}>
                  {OUTING_STATUS_LABELS[o.status]}
                </span>
                {inDays !== null && inDays >= 0 && (
                  <span className="absolute right-4 top-4 rounded-full bg-gradient-to-r from-accent to-accentsoft px-3 py-1.5 text-[11px] font-extrabold text-[#06101f] shadow-lg">
                    em {inDays}d
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <h3 className="line-clamp-2 text-xl font-extrabold tracking-tight text-white">{o.name}</h3>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
                    <MapPin className="h-4 w-4 shrink-0 text-accent" /> <span className="truncate">{o.address ?? 'Local a definir'}</span>
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {o.starts_at ? `${fmtDateShort(o.starts_at)}${tripName(o.trip_id) ? ` • ${tripName(o.trip_id)}` : ''}` : 'Data a definir'}
                  </p>

                  <div className="mt-3.5 flex items-center justify-between gap-2 rounded-full border border-white/12 bg-black/45 p-1.5 backdrop-blur-xl">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/10">
                      <Wallet className="h-4.5 w-4.5" />
                    </span>
                    <span className="min-w-0 flex-1 text-center">
                      <span className="block truncate text-sm font-extrabold text-white">
                        {brl(spent)} <span className="font-medium text-slate-400">de {brl(o.budget_cents)}</span>
                      </span>
                      <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-slate-500">gasto • orçamento</span>
                    </span>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accentsoft text-[#06101f] shadow-[0_10px_24px_rgba(169,199,255,0.35)]">
                      <ArrowRight className="h-5 w-5" />
                    </span>
                  </div>

                  {o.budget_cents > 0 && (
                    <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/15">
                      <div
                        className={cn('h-full rounded-full transition-all', spent > o.budget_cents ? 'bg-danger' : 'bg-accent')}
                        style={{ width: `${Math.min(100, (spent / o.budget_cents) * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              </motion.button>
            )
          })}
        </div>
      )}

      <OutingFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initial={null}
        presetTripId={presetTrip || undefined}
        onSaved={() => undefined}
      />
    </div>
  )
}
