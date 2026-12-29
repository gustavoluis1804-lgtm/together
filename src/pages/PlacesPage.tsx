import { useMemo, useState } from 'react'
import {
  ArrowUpRight, BedDouble, Compass, ExternalLink, Heart, MapPin, Pencil, Plus,
  Search, SlidersHorizontal, Trash2, UtensilsCrossed, Car, Sparkle, Bookmark,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import {
  Card, ConfirmDialog, EmptyState, Field, MapView, Modal, PlaceSearchInput,
  SectionTitle, btnVariant, chipCls, circleBtnCls, glassPillCls, inputCls,
} from '../components/ui'
import type { PlaceCategory, SavedPlace } from '../lib/types'
import { mapsDirectionsUrl, mapsSearchUrl } from '../lib/services'
import { cn } from '../lib/cn'

const CATEGORY_META: Record<PlaceCategory, { label: string; icon: typeof UtensilsCrossed; color: string }> = {
  restaurante: { label: 'Restaurante', icon: UtensilsCrossed, color: '#F59E0B' },
  atracao: { label: 'Atração', icon: Sparkle, color: '#2DD4BF' },
  hospedagem: { label: 'Hospedagem', icon: BedDouble, color: '#3985F5' },
  transporte: { label: 'Transporte', icon: Car, color: '#A78BFA' },
  outro: { label: 'Outro', icon: Compass, color: '#94A3B8' },
}

interface FormState {
  name: string; category: PlaceCategory; address: string
  lat: number | null; lng: number | null; notes: string; url: string; favorite: boolean
}

const emptyForm = (): FormState => ({
  name: '', category: 'atracao', address: '', lat: null, lng: null, notes: '', url: '', favorite: false,
})

export default function PlacesPage() {
  const { db, toast } = useApp()
  const { rows: places } = useTable('saved_places')
  const [filter, setFilter] = useState<'all' | PlaceCategory | 'fav'>('all')
  const [query, setQuery] = useState('')
  const [showFilters, setShowFilters] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SavedPlace | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [deleting, setDeleting] = useState<SavedPlace | null>(null)

  const visible = places
    .filter((p) => (filter === 'all' ? true : filter === 'fav' ? p.favorite : p.category === filter))
    .filter((p) => {
      const q = query.trim().toLowerCase()
      if (!q) return true
      return `${p.name} ${p.address ?? ''} ${p.notes ?? ''} ${CATEGORY_META[p.category].label}`
        .toLowerCase()
        .includes(q)
    })

  const featured = [...visible].sort((a, b) => Number(b.favorite) - Number(a.favorite))

  const markers = useMemo(
    () =>
      places
        .filter((p) => p.lat !== null && p.lng !== null)
        .map((p) => ({ lat: p.lat as number, lng: p.lng as number, label: p.name, color: CATEGORY_META[p.category].color })),
    [places]
  )

  const openNew = () => { setEditing(null); setForm(emptyForm()); setModalOpen(true) }

  const openEdit = (p: SavedPlace) => {
    setEditing(p)
    setForm({
      name: p.name, category: p.category, address: p.address ?? '',
      lat: p.lat, lng: p.lng, notes: p.notes ?? '', url: p.url ?? '', favorite: p.favorite,
    })
    setModalOpen(true)
  }

  const save = async () => {
    if (!form.name.trim()) { toast('Dê um nome ao lugar.', 'error'); return }
    const payload: Record<string, unknown> = {
      name: form.name.trim(), category: form.category,
      address: form.address.trim() || null, lat: form.lat, lng: form.lng,
      notes: form.notes.trim() || null, url: form.url.trim() || null, favorite: form.favorite,
    }
    try {
      if (editing) {
        await db.update('saved_places', editing.id, payload)
        toast('Lugar atualizado.')
      } else {
        await db.insert('saved_places', payload)
        toast('Lugar salvo nos destinos.')
      }
      setModalOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error')
    }
  }

  const toggleFav = async (p: SavedPlace) => {
    await db.update('saved_places', p.id, { favorite: !p.favorite })
  }

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Destinos"
        subtitle="Restaurantes, atrações e hospedagens salvos para as próximas viagens."
        action={<button onClick={openNew} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Salvar lugar</button>}
      />

      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] p-1.5 pl-4 backdrop-blur transition focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/15 sm:max-w-xl">
          <Search className="h-5 w-5 shrink-0 text-accent" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar destinos, restaurantes, hotéis…"
            className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-500"
            aria-label="Buscar destinos salvos"
          />
        </div>
        <button
          onClick={() => setShowFilters((v) => !v)}
          className={cn(circleBtnCls, 'h-12 w-12 shrink-0', showFilters && 'bg-accent text-[#06101f] hover:bg-accent')}
          aria-label={showFilters ? 'Ocultar filtros' : 'Mostrar filtros'}
          title="Filtros"
        >
          <SlidersHorizontal className="h-5 w-5" />
        </button>
      </div>

      {showFilters && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {([
            ['all', 'Todos'],
            ['fav', 'Favoritos'],
            ['restaurante', 'Restaurantes'],
            ['atracao', 'Atrações'],
            ['hospedagem', 'Hospedagens'],
            ['transporte', 'Transporte'],
            ['outro', 'Outros'],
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
      )}

      {featured.length > 0 && (
        <div>
          <div className="mb-3 flex items-end justify-between gap-3">
            <h3 className="text-lg font-extrabold tracking-tight text-white">Em destaque</h3>
            <span className="text-xs font-semibold text-slate-500">{featured.length} {featured.length === 1 ? 'lugar salvo' : 'lugares salvos'}</span>
          </div>
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {featured.map((p) => {
              const meta = CATEGORY_META[p.category]
              const Icon = meta.icon
              return (
                <article
                  key={p.id}
                  className="group relative h-48 w-[272px] shrink-0 snap-start overflow-hidden rounded-[28px] border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.4)]"
                  style={{ background: `linear-gradient(155deg, ${meta.color}3d 0%, #0b0d10 64%)` }}
                >
                  <Icon
                    className="absolute -bottom-6 -right-4 h-36 w-36 opacity-[0.16] transition duration-500 group-hover:scale-110"
                    style={{ color: meta.color }}
                  />
                  <span className={cn(glassPillCls, 'absolute left-4 top-4')}>
                    {meta.label}
                  </span>
                  <button
                    onClick={() => void toggleFav(p)}
                    className={cn(circleBtnCls, 'absolute right-4 top-4 h-10 w-10', p.favorite && 'bg-accent text-[#06101f] hover:bg-accent')}
                    title={p.favorite ? 'Remover dos favoritos' : 'Favoritar'}
                    aria-label="Favoritar lugar"
                  >
                    <Heart className={cn('h-4.5 w-4.5', p.favorite && 'fill-current')} />
                  </button>
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <h4 className="line-clamp-1 text-base font-extrabold tracking-tight text-white">{p.name}</h4>
                    <p className="line-clamp-1 text-xs text-slate-300">{p.address ?? p.notes ?? meta.label}</p>
                    {(p.address || (p.lat !== null && p.lng !== null)) && (
                      <a
                        href={p.address ? mapsSearchUrl(p.address) : mapsDirectionsUrl(p.lat as number, p.lng as number)}
                        target="_blank"
                        rel="noreferrer"
                        className={cn(glassPillCls, 'mt-2.5 px-3 py-1.5')}
                      >
                        Ver no mapa <ArrowUpRight className="h-3.5 w-3.5 text-accent" />
                      </a>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      )}

      {markers.length > 0 ? (
        <div>
          <h3 className="mb-3 text-lg font-extrabold tracking-tight text-white">Mapa dos destinos</h3>
          <MapView markers={markers} center={markers[0]} zoom={11} height={320} />
        </div>
      ) : places.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-7 w-7" />}
          title="Nenhum lugar no mapa ainda"
          description="Salve restaurantes e atrações com endereço — eles aparecem aqui no mapa e podem ser vinculados aos passeios."
        >
          <button onClick={openNew} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Salvar primeiro lugar</button>
        </EmptyState>
      ) : null}

      {visible.length === 0 && places.length > 0 ? (
        <p className="py-4 text-center text-sm text-slate-400">Nenhum lugar encontrado para este filtro.</p>
      ) : visible.length > 0 ? (
        <div>
          <h3 className="mb-3 text-lg font-extrabold tracking-tight text-white">Lugares de vocês</h3>
          <div className="grid gap-3 lg:grid-cols-2">
            {visible.map((p) => {
              const meta = CATEGORY_META[p.category]
              const Icon = meta.icon
              return (
                <Card key={p.id} className="group relative flex gap-3 overflow-hidden p-3 transition hover:border-accent/35 sm:gap-4 sm:p-4">
                  <div
                    className="relative flex h-28 w-24 shrink-0 items-center justify-center overflow-hidden rounded-[22px] sm:h-32 sm:w-36"
                    style={{ background: `linear-gradient(155deg, ${meta.color}40 0%, #0b0d10 68%)` }}
                  >
                    <Icon className="h-10 w-10" style={{ color: meta.color }} />
                    <span className={cn(glassPillCls, 'absolute left-2 top-2 px-2 py-1')}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col py-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-1 font-extrabold tracking-tight text-white">{p.name}</p>
                      <button
                        onClick={() => void toggleFav(p)}
                        className={cn(circleBtnCls, 'h-9 w-9', p.favorite && 'bg-accent text-[#06101f] hover:bg-accent')}
                        title={p.favorite ? 'Remover dos favoritos' : 'Favoritar'}
                        aria-label="Favoritar lugar"
                      >
                        <Heart className={cn('h-4 w-4', p.favorite && 'fill-current')} />
                      </button>
                    </div>
                    {p.address && (
                      <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-400">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> <span className="line-clamp-2">{p.address}</span>
                      </p>
                    )}
                    {p.notes && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{p.notes}</p>}
                    <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                      {p.lat !== null && p.lng !== null && (
                        <a href={mapsDirectionsUrl(p.lat, p.lng)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-bold text-slate-100 ring-1 ring-white/10 transition hover:bg-white/[0.12]">
                          <Compass className="h-3.5 w-3.5 text-accent" /> Rota
                        </a>
                      )}
                      {p.address && (
                        <a href={mapsSearchUrl(p.address)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-bold text-slate-100 ring-1 ring-white/10 transition hover:bg-white/[0.12]">
                          <ExternalLink className="h-3.5 w-3.5" /> Mapa
                        </a>
                      )}
                      {p.url && (
                        <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-bold text-slate-100 ring-1 ring-white/10 transition hover:bg-white/[0.12]">
                          <Bookmark className="h-3.5 w-3.5" /> Site
                        </a>
                      )}
                      <span className="ml-auto flex gap-1.5">
                        <button onClick={() => openEdit(p)} className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-slate-200 transition hover:bg-white/20 active:scale-95" aria-label="Editar lugar">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button onClick={() => setDeleting(p)} className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-slate-200 transition hover:bg-danger/25 hover:text-red-200 active:scale-95" aria-label="Excluir lugar">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </span>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        </div>
      ) : null}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar lugar' : 'Salvar lugar'}>
        <div className="space-y-4">
          <Field label="Nome do lugar">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Fondue La Caceria" className={inputCls} autoFocus />
          </Field>
          <Field label="Endereço">
            <PlaceSearchInput
              value={form.address}
              onChange={(v) => setForm({ ...form, address: v })}
              onSelect={(p) => setForm((f) => ({ ...f, name: f.name || p.name, address: p.address, lat: p.lat, lng: p.lng }))}
              placeholder="Buscar endereço ou lugar…"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Categoria">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as PlaceCategory })} className={inputCls}>
                {(Object.keys(CATEGORY_META) as PlaceCategory[]).map((c) => (
                  <option key={c} value={c}>{CATEGORY_META[c].label}</option>
                ))}
              </select>
            </Field>
            <Field label="Link (opcional)">
              <input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" className={inputCls} />
            </Field>
          </div>
          <Field label="Observações">
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} placeholder="Ex.: reservar com antecedência, prato típico…" className={inputCls} />
          </Field>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-200">
            <input type="checkbox" checked={form.favorite} onChange={(e) => setForm({ ...form, favorite: e.target.checked })} className="h-4.5 w-4.5 rounded accent-[#3985F5]" />
            Marcar como favorito
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <button onClick={() => setModalOpen(false)} className={btnVariant('ghost')}>Cancelar</button>
            <button onClick={() => void save()} className={btnVariant('primary')}>{editing ? 'Salvar alterações' : 'Salvar lugar'}</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Excluir lugar"
        description={`“${deleting?.name}” será removido dos destinos salvos.`}
        confirmLabel="Excluir lugar"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) void db.remove('saved_places', deleting.id).then(() => toast('Lugar excluído.'))
          setDeleting(null)
        }}
      />
    </div>
  )
}
