import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, CalendarRange, Footprints, MapPin, Pencil, Plane, Plus, Trash2, Wallet,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import { TripFormModal } from './TripsPage'
import {
  Card, ConfirmDialog, EmptyState, MapView, WeatherCard, btnVariant,
} from '../components/ui'
import { brl, daysUntil, fmtDateShort } from '../lib/format'
import { cn } from '../lib/cn'

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { db, toast } = useApp()
  const { rows: trips, refresh: refreshTrips } = useTable('trips')
  const { rows: outings } = useTable('outings')
  const { rows: expenses } = useTable('expenses')
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  const trip = trips.find((t) => t.id === id)

  const myOutings = useMemo(
    () => outings.filter((o) => o.trip_id === id).sort((a, b) => String(a.starts_at ?? '').localeCompare(String(b.starts_at ?? ''))),
    [outings, id]
  )

  const spent = useMemo(() => {
    const outingIds = new Set(myOutings.map((o) => o.id))
    return expenses
      .filter((e) => e.trip_id === id || (e.outing_id && outingIds.has(e.outing_id)))
      .reduce((a, e) => a + e.amount_cents, 0)
  }, [expenses, id, myOutings])

  if (!trip) {
    return (
      <EmptyState icon={<Plane className="h-7 w-7" />} title="Viagem não encontrada" description="Este roteiro pode ter sido excluído.">
        <Link to="/viagens" className={btnVariant('primary')}>Voltar para viagens</Link>
      </EmptyState>
    )
  }

  const remove = async () => {
    try {
      await db.remove('trips', trip.id)
      toast('Viagem excluída.')
      navigate('/viagens')
    } catch {
      toast('Não foi possível excluir.', 'error')
    }
    setConfirmDel(false)
  }

  const progress = trip.budget_cents > 0 ? Math.min(100, (spent / trip.budget_cents) * 100) : 0
  const countdown = trip.starts_at ? daysUntil(trip.starts_at) : null

  return (
    <div className="space-y-6">
      <button onClick={() => navigate('/viagens')} className="inline-flex items-center gap-1.5 text-sm font-semibold text-mut transition hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Todas as viagens
      </button>

      <div className="relative overflow-hidden rounded-3xl border border-line shadow-2xl shadow-black/40">
        <img
          src={trip.cover_url ?? 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=1800&auto=format&fit=crop'}
          alt="" className="h-64 w-full object-cover sm:h-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-white sm:text-3xl">{trip.name}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-300">
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-primary" /> {trip.destination ?? 'Destino a definir'}</span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarRange className="h-4 w-4 text-primary" />
                  {trip.starts_at ? `${fmtDateShort(trip.starts_at)}${trip.ends_at ? ` → ${fmtDateShort(trip.ends_at)}` : ''}` : 'Datas a definir'}
                </span>
                {countdown !== null && countdown >= 0 && (
                  <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-white">faltam {countdown} dias</span>
                )}
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setEditOpen(true)} className={btnVariant('ghost')}><Pencil className="h-4 w-4" /> Editar</button>
              <button onClick={() => setConfirmDel(true)} className={btnVariant('danger')}><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-bold text-white"><Wallet className="h-4.5 w-4.5 text-success" /> Orçamento da viagem</h3>
          <p className="mt-3 text-2xl font-extrabold text-white">{brl(spent)}</p>
          <p className="text-sm text-mut">de {brl(trip.budget_cents)} previstos</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface2">
            <div
              className={cn('h-full rounded-full transition-all', spent > trip.budget_cents ? 'bg-danger' : 'bg-success')}
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-mut">
            {trip.budget_cents - spent >= 0
              ? `Restam ${brl(trip.budget_cents - spent)} do orçamento.`
              : `Acima do orçamento em ${brl(spent - trip.budget_cents)}.`}
          </p>
          <Link to={`/financas?viagem=${trip.id}`} className={cn(btnVariant('soft'), 'mt-4 w-full')}>
            Ver despesas da viagem
          </Link>
          {trip.description && (
            <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-slate-300">{trip.description}</p>
          )}
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <WeatherCard lat={trip.lat} lng={trip.lng} targetDate={trip.starts_at} />
          {trip.lat !== null && trip.lng !== null && (
            <MapView
              markers={[{ lat: trip.lat, lng: trip.lng, label: trip.name }]}
              center={{ lat: trip.lat, lng: trip.lng }}
              zoom={12}
              height={260}
            />
          )}
        </div>
      </div>

      <div>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Footprints className="h-5 w-5 text-primary" /> Passeios desta viagem
            </h2>
            <p className="text-sm text-mut">Atividades, restaurantes e hospedagem organizados por dia.</p>
          </div>
          <Link to={`/passeios?novo=1&viagem=${trip.id}`} className={btnVariant('primary')}>
            <Plus className="h-4 w-4" /> Adicionar passeio
          </Link>
        </div>

        {myOutings.length === 0 ? (
          <EmptyState
            icon={<Footprints className="h-7 w-7" />}
            title="Nenhum passeio nesta viagem ainda"
            description="Adicione os passeios dos dias da viagem: Lago Negro, museus, restaurantes… cada um com horário, mapa e checklist."
          >
            <Link to={`/passeios?novo=1&viagem=${trip.id}`} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Criar passeio</Link>
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {myOutings.map((o) => (
              <button
                key={o.id}
                onClick={() => navigate(`/passeios/${o.id}`)}
                className="group overflow-hidden rounded-3xl border border-line bg-surface text-left shadow-xl shadow-black/25 transition hover:border-primary/40"
              >
                <img
                  src={o.cover_url ?? 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=1200&auto=format&fit=crop'}
                  alt="" className="h-40 w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="p-4">
                  <h3 className="line-clamp-1 font-bold text-white">{o.name}</h3>
                  <p className="mt-1 line-clamp-1 text-xs text-mut">
                    {o.starts_at ? fmtDateShort(o.starts_at) : 'Sem data'}{o.address ? ` • ${o.address}` : ''}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-slate-300">Orçamento: {brl(o.budget_cents)}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <TripFormModal open={editOpen} onClose={() => setEditOpen(false)} initial={trip} onSaved={refreshTrips} />
      <ConfirmDialog
        open={confirmDel}
        title="Excluir viagem"
        description="A viagem será excluída. Os passeios vinculados ficarão apenas sem viagem associada. Esta ação não pode ser desfeita."
        confirmLabel="Excluir viagem"
        onCancel={() => setConfirmDel(false)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
