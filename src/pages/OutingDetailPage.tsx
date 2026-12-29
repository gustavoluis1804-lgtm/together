import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, BedDouble, Bus, CalendarClock, Check, Clock3, Footprints,
  ListChecks, MapPin, Navigation, Pencil, Plus, Receipt, StickyNote,
  Trash2, Wallet,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import { OutingFormModal, OUTING_STATUS_LABELS } from '../components/OutingForm'
import {
  Card, ConfirmDialog, EmptyState, Field, MapView, Modal, PlaceSearchInput,
  WeatherCard, btnVariant, inputCls,
} from '../components/ui'
import type { Activity } from '../lib/types'
import {
  brl, fmtDateTime, fromDateTimeLocalValue, parseMoneyToCents, toDateTimeLocalValue,
} from '../lib/format'
import { mapsDirectionsUrl } from '../lib/services'
import { cn } from '../lib/cn'

const ACTIVITY_CATEGORIES = ['Chegada', 'Atração', 'Refeição', 'Natureza', 'Hospedagem', 'Transporte', 'Compras', 'Outro']

interface ActivityForm {
  title: string; description: string; startsAt: string; endsAt: string
  location: string; lat: number | null; lng: number | null
  category: string; cost: string
}

const emptyActivity = (): ActivityForm => ({
  title: '', description: '', startsAt: '', endsAt: '', location: '',
  lat: null, lng: null, category: 'Atração', cost: '',
})

export default function OutingDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { db, toast } = useApp()
  const { rows: outings } = useTable('outings')
  const { rows: trips } = useTable('trips')
  const { rows: activities, refresh: refreshActivities } = useTable('activities', { outing_id: id })
  const { rows: checklistItems } = useTable('checklist_items', { outing_id: id })
  const { rows: expenses } = useTable('expenses')
  const { rows: savedPlaces } = useTable('saved_places')

  const [editOpen, setEditOpen] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [actModalOpen, setActModalOpen] = useState(false)
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null)
  const [actForm, setActForm] = useState<ActivityForm>(emptyActivity())
  const [newCheckItem, setNewCheckItem] = useState('')
  const [deletingActivity, setDeletingActivity] = useState<Activity | null>(null)

  const outing = outings.find((o) => o.id === id)
  const trip = outing?.trip_id ? trips.find((t) => t.id === outing.trip_id) : undefined

  const sortedActivities = useMemo(
    () => [...activities].sort((a, b) => String(a.starts_at ?? '').localeCompare(String(b.starts_at ?? '')) || a.sort_order - b.sort_order),
    [activities]
  )

  const outingExpenses = useMemo(() => expenses.filter((e) => e.outing_id === id), [expenses, id])
  const spent = outingExpenses.reduce((a, e) => a + e.amount_cents, 0)

  const mapMarkers = useMemo(() => {
    const markers: { lat: number; lng: number; label?: string; color?: string }[] = []
    if (outing?.lat != null && outing?.lng != null) markers.push({ lat: outing.lat, lng: outing.lng, label: outing.name })
    for (const a of sortedActivities) {
      if (a.lat != null && a.lng != null) markers.push({ lat: a.lat, lng: a.lng, label: a.title, color: '#2DD4BF' })
    }
    return markers
  }, [outing, sortedActivities])

  if (!outing) {
    return (
      <EmptyState icon={<Footprints className="h-7 w-7" />} title="Passeio não encontrado" description="Este passeio pode ter sido excluído.">
        <Link to="/passeios" className={btnVariant('primary')}>Voltar para passeios</Link>
      </EmptyState>
    )
  }

  const removeOuting = async () => {
    try {
      await db.remove('outings', outing.id)
      toast('Passeio excluído.')
      navigate('/passeios')
    } catch {
      toast('Não foi possível excluir.', 'error')
    }
    setConfirmDel(false)
  }

  const openNewActivity = () => {
    setEditingActivity(null)
    setActForm(emptyActivity())
    setActModalOpen(true)
  }

  const openEditActivity = (a: Activity) => {
    setEditingActivity(a)
    setActForm({
      title: a.title, description: a.description ?? '',
      startsAt: toDateTimeLocalValue(a.starts_at), endsAt: toDateTimeLocalValue(a.ends_at),
      location: a.location ?? '', lat: a.lat, lng: a.lng,
      category: a.category, cost: a.estimated_cost_cents ? (a.estimated_cost_cents / 100).toFixed(2).replace('.', ',') : '',
    })
    setActModalOpen(true)
  }

  const saveActivity = async () => {
    if (!actForm.title.trim()) { toast('Dê um nome à atividade.', 'error'); return }
    const payload: Record<string, unknown> = {
      outing_id: outing.id,
      title: actForm.title.trim(),
      description: actForm.description.trim() || null,
      starts_at: fromDateTimeLocalValue(actForm.startsAt),
      ends_at: fromDateTimeLocalValue(actForm.endsAt),
      location: actForm.location.trim() || null,
      lat: actForm.lat, lng: actForm.lng,
      category: actForm.category,
      estimated_cost_cents: parseMoneyToCents(actForm.cost),
      sort_order: editingActivity?.sort_order ?? sortedActivities.length + 1,
    }
    try {
      if (editingActivity) {
        await db.update('activities', editingActivity.id, payload)
        toast('Atividade atualizada.')
      } else {
        await db.insert('activities', payload)
        toast('Atividade adicionada ao roteiro.')
      }
      setActModalOpen(false)
      void refreshActivities()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error')
    }
  }

  const toggleActivityDone = async (a: Activity) => {
    await db.update('activities', a.id, { done: !a.done })
    void refreshActivities()
  }

  const addCheckItem = async () => {
    const label = newCheckItem.trim()
    if (!label) return
    await db.insert('checklist_items', {
      outing_id: outing.id, checklist_id: null, label, done: false,
      sort_order: checklistItems.length + 1,
    })
    setNewCheckItem('')
  }

  const saveAsPlace = async () => {
    if (outing.lat === null || outing.lng === null) {
      toast('Este passeio ainda não tem coordenadas para salvar como destino.', 'error')
      return
    }
    if (savedPlaces.some((p) => p.name === outing.name && p.lat === outing.lat)) {
      toast('Este lugar já está nos destinos salvos.', 'info')
      return
    }
    await db.insert('saved_places', {
      name: outing.name, category: 'atracao', address: outing.address,
      lat: outing.lat, lng: outing.lng, notes: outing.description, favorite: false, url: null,
    })
    toast('Lugar salvo em Destinos.')
  }

  const checklistDone = checklistItems.filter((c) => c.done).length
  const progress = outing.budget_cents > 0 ? Math.min(100, (spent / outing.budget_cents) * 100) : 0

  return (
    <div className="space-y-6">
      <button onClick={() => navigate('/passeios')} className="inline-flex items-center gap-1.5 text-sm font-semibold text-mut transition hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Todos os passeios
      </button>

      <div className="relative overflow-hidden rounded-3xl border border-line shadow-2xl shadow-black/40">
        <img
          src={outing.cover_url ?? 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=1800&auto=format&fit=crop'}
          alt="" className="h-60 w-full object-cover sm:h-72"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-2xl">
              <p className="mb-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-white">
                  {OUTING_STATUS_LABELS[outing.status]}
                </span>
                {trip && (
                  <Link to={`/viagens/${trip.id}`} className="rounded-full bg-black/55 px-2.5 py-0.5 text-xs font-bold text-white backdrop-blur hover:bg-black/70">
                    {trip.name}
                  </Link>
                )}
              </p>
              <h1 className="text-2xl font-extrabold text-white sm:text-3xl">{outing.name}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-300">
                <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-4 w-4 text-primary" /> {outing.starts_at ? fmtDateTime(outing.starts_at) : 'Data a definir'}</span>
                {outing.address && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-primary" /> {outing.address}</span>}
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
        {/* Coluna principal */}
        <div className="space-y-4 lg:col-span-2">
          <Card className="p-5">
            {outing.description && <p className="text-sm leading-relaxed text-slate-300">{outing.description}</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {outing.transport && (
                <p className="flex items-start gap-2.5 text-sm text-slate-300">
                  <Bus className="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" />
                  <span><strong className="text-white">Transporte:</strong> {outing.transport}</span>
                </p>
              )}
              {outing.lodging && (
                <p className="flex items-start gap-2.5 text-sm text-slate-300">
                  <BedDouble className="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" />
                  <span><strong className="text-white">Hospedagem:</strong> {outing.lodging}</span>
                </p>
              )}
              {outing.notes && (
                <p className="flex items-start gap-2.5 text-sm text-slate-300 sm:col-span-2">
                  <StickyNote className="mt-0.5 h-4.5 w-4.5 shrink-0 text-warning" />
                  <span><strong className="text-white">Observações:</strong> {outing.notes}</span>
                </p>
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {outing.lat !== null && outing.lng !== null && (
                <a href={mapsDirectionsUrl(outing.lat, outing.lng)} target="_blank" rel="noreferrer" className={btnVariant('ghost')}>
                  <Navigation className="h-4 w-4" /> Traçar rota externa
                </a>
              )}
              <button onClick={() => void saveAsPlace()} className={btnVariant('ghost')}>
                <MapPin className="h-4 w-4" /> Salvar em Destinos
              </button>
              <Link to={`/financas?novo=1&passeio=${outing.id}`} className={btnVariant('soft')}>
                <Receipt className="h-4 w-4" /> Lançar despesa
              </Link>
            </div>
          </Card>

          <WeatherCard lat={outing.lat} lng={outing.lng} targetDate={outing.starts_at} />

          {mapMarkers.length > 0 && (
            <MapView markers={mapMarkers} center={mapMarkers[0]} zoom={14} height={300} />
          )}

          {/* Atividades */}
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-bold text-white">
                <Clock3 className="h-4.5 w-4.5 text-primary" /> Roteiro do dia
              </h3>
              <button onClick={openNewActivity} className={btnVariant('soft')}><Plus className="h-4 w-4" /> Atividade</button>
            </div>
            {sortedActivities.length === 0 ? (
              <p className="py-4 text-center text-sm text-mut">Nenhuma atividade ainda. Monte o roteiro hora a hora: chegada, restaurante, atração…</p>
            ) : (
              <ol className="relative space-y-1 border-l-2 border-line/70 pl-6">
                {sortedActivities.map((a) => (
                  <li key={a.id} className="relative py-2">
                    <button
                      onClick={() => void toggleActivityDone(a)}
                      title={a.done ? 'Marcar como pendente' : 'Marcar como feita'}
                      className={cn(
                        'absolute -left-[38px] top-3 flex h-6 w-6 items-center justify-center rounded-full border-2 transition',
                        a.done ? 'border-success bg-success text-white' : 'border-line bg-surface2 text-transparent hover:border-primary'
                      )}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <div className="flex items-start justify-between gap-3">
                      <div className={cn('min-w-0', a.done && 'opacity-60')}>
                        <p className={cn('font-semibold text-white', a.done && 'line-through')}>{a.title}</p>
                        <p className="text-xs text-mut">
                          {a.starts_at ? fmtDateTime(a.starts_at) : 'Horário livre'}
                          {a.location ? ` • ${a.location}` : ''}
                          {a.estimated_cost_cents > 0 ? ` • estimado ${brl(a.estimated_cost_cents)}` : ''}
                        </p>
                        {a.description && <p className="mt-0.5 text-sm text-slate-400">{a.description}</p>}
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button onClick={() => openEditActivity(a)} className="rounded-lg p-2 text-mut transition hover:bg-white/10 hover:text-white" aria-label="Editar atividade">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => setDeletingActivity(a)} className="rounded-lg p-2 text-mut transition hover:bg-danger/15 hover:text-red-300" aria-label="Excluir atividade">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        {/* Coluna lateral */}
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-bold text-white"><Wallet className="h-4.5 w-4.5 text-success" /> Orçamento do passeio</h3>
            <p className="mt-3 text-2xl font-extrabold text-white">{brl(spent)}</p>
            <p className="text-sm text-mut">de {brl(outing.budget_cents)} previstos</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface2">
              <div className={cn('h-full rounded-full transition-all', spent > outing.budget_cents ? 'bg-danger' : 'bg-primary')} style={{ width: `${progress}%` }} />
            </div>
            {outingExpenses.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-line pt-4">
                {outingExpenses.slice(0, 5).map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-slate-300">{e.description}</span>
                    <span className="shrink-0 font-semibold text-white">{brl(e.amount_cents)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link to={`/financas?passeio=${outing.id}`} className={cn(btnVariant('soft'), 'mt-4 w-full')}>
              Ver no financeiro
            </Link>
          </Card>

          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-bold text-white">
              <ListChecks className="h-4.5 w-4.5 text-primary" /> Checklist
              <span className="ml-auto text-xs font-semibold text-mut">{checklistDone}/{checklistItems.length}</span>
            </h3>
            <div className="mt-3 flex gap-2">
              <input
                value={newCheckItem}
                onChange={(e) => setNewCheckItem(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void addCheckItem() }}
                placeholder="Ex.: levar agasalho…"
                className={inputCls}
              />
              <button onClick={() => void addCheckItem()} className={btnVariant('primary')} aria-label="Adicionar item"><Plus className="h-4 w-4" /></button>
            </div>
            <ul className="mt-3 space-y-1">
              {checklistItems
                .sort((a, b) => a.sort_order - b.sort_order)
                .map((item) => (
                  <li key={item.id} className="group flex items-center gap-2.5 rounded-xl px-2 py-2 transition hover:bg-surface2">
                    <button
                      onClick={() => void db.update('checklist_items', item.id, { done: !item.done })}
                      className={cn(
                        'flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md border-2 transition',
                        item.done ? 'border-success bg-success text-white' : 'border-line text-transparent hover:border-primary'
                      )}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <span className={cn('flex-1 text-sm text-slate-200', item.done && 'text-slate-500 line-through')}>{item.label}</span>
                    <button
                      onClick={() => void db.remove('checklist_items', item.id)}
                      className="rounded-md p-1.5 text-slate-600 opacity-0 transition hover:text-red-300 group-hover:opacity-100"
                      aria-label="Remover item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              {checklistItems.length === 0 && <p className="py-2 text-sm text-mut">Adicione o que não pode faltar neste passeio.</p>}
            </ul>
          </Card>
        </div>
      </div>

      <OutingFormModal open={editOpen} onClose={() => setEditOpen(false)} initial={outing} onSaved={() => undefined} />

      <ConfirmDialog
        open={confirmDel}
        title="Excluir passeio"
        description="O passeio e seu roteiro serão excluídos. Despesas lançadas serão mantidas no financeiro, apenas sem vínculo."
        confirmLabel="Excluir passeio"
        onCancel={() => setConfirmDel(false)}
        onConfirm={() => void removeOuting()}
      />

      <ConfirmDialog
        open={!!deletingActivity}
        title="Excluir atividade"
        description={`“${deletingActivity?.title}” sairá do roteiro deste passeio.`}
        confirmLabel="Excluir atividade"
        onCancel={() => setDeletingActivity(null)}
        onConfirm={() => {
          if (deletingActivity) {
            void db.remove('activities', deletingActivity.id).then(() => {
              toast('Atividade excluída.')
              void refreshActivities()
            })
          }
          setDeletingActivity(null)
        }}
      />

      <Modal open={actModalOpen} onClose={() => setActModalOpen(false)} title={editingActivity ? 'Editar atividade' : 'Nova atividade'}>
        <div className="space-y-4">
          <Field label="Nome da atividade">
            <input value={actForm.title} onChange={(e) => setActForm({ ...actForm, title: e.target.value })} placeholder="Ex.: Pedalinho no lago" className={inputCls} autoFocus />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Início">
              <input type="datetime-local" value={actForm.startsAt} onChange={(e) => setActForm({ ...actForm, startsAt: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Término">
              <input type="datetime-local" value={actForm.endsAt} onChange={(e) => setActForm({ ...actForm, endsAt: e.target.value })} className={inputCls} />
            </Field>
          </div>
          <Field label="Local">
            <PlaceSearchInput
              value={actForm.location}
              onChange={(v) => setActForm({ ...actForm, location: v })}
              onSelect={(p) => setActForm((f) => ({ ...f, location: p.address, lat: p.lat, lng: p.lng }))}
              placeholder="Buscar endereço ou lugar…"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria">
              <select value={actForm.category} onChange={(e) => setActForm({ ...actForm, category: e.target.value })} className={inputCls}>
                {ACTIVITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Custo estimado (R$)">
              <input inputMode="decimal" value={actForm.cost} onChange={(e) => setActForm({ ...actForm, cost: e.target.value })} placeholder="0,00" className={inputCls} />
            </Field>
          </div>
          <Field label="Descrição">
            <textarea value={actForm.description} onChange={(e) => setActForm({ ...actForm, description: e.target.value })} rows={2} className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2">
            <button onClick={() => setActModalOpen(false)} className={btnVariant('ghost')}>Cancelar</button>
            <button onClick={() => void saveActivity()} className={btnVariant('primary')}>
              {editingActivity ? 'Salvar alterações' : 'Adicionar ao roteiro'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
