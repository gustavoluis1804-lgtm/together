import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight, Check, ExternalLink, Footprints, ListTodo, MapPin, Pencil, Plane,
  Plus, Search, Trash2,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import {
  ConfirmDialog, EmptyState, Field, Modal, PhotoUpload, SectionTitle,
  btnVariant, chipCls, circleBtnCls, glassPillCls, inputCls,
} from '../components/ui'
import type { WishlistItem } from '../lib/types'
import { brl, parseMoneyToCents } from '../lib/format'
import { moneyInput } from './TripsPage'
import { cn } from '../lib/cn'

const PRIORITY_META: Record<WishlistItem['priority'], { label: string; cls: string }> = {
  alta: { label: 'Alta prioridade', cls: 'bg-danger/25 text-red-100 ring-danger/45' },
  media: { label: 'Prioridade média', cls: 'bg-warning/25 text-amber-100 ring-warning/45' },
  baixa: { label: 'Prioridade baixa', cls: 'bg-white/10 text-white ring-white/20' },
}

const STATUS_LABELS: Record<WishlistItem['status'], string> = {
  wish: 'Desejado', planned: 'Planejado', done: 'Realizado',
}

interface FormState {
  name: string; description: string; location: string; category: string
  priority: WishlistItem['priority']; cost: string; url: string
  photoUrl: string | null; status: WishlistItem['status']
}

const emptyForm = (): FormState => ({
  name: '', description: '', location: '', category: 'Experiência',
  priority: 'media', cost: '', url: '', photoUrl: null, status: 'wish',
})

export default function WishlistPage() {
  const { db, toast } = useApp()
  const navigate = useNavigate()
  const { rows: items, loading } = useTable('wishlists')
  const [filter, setFilter] = useState<'all' | WishlistItem['status']>('all')
  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<WishlistItem | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [deleting, setDeleting] = useState<WishlistItem | null>(null)

  const visible = useMemo(
    () =>
      items
        .filter((i) => filter === 'all' || i.status === filter)
        .filter((i) => !query.trim() || i.name.toLowerCase().includes(query.toLowerCase()) || (i.location ?? '').toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => {
          const rank = { alta: 0, media: 1, baixa: 2 }
          return rank[a.priority] - rank[b.priority]
        }),
    [items, filter, query]
  )

  const openNew = () => { setEditing(null); setForm(emptyForm()); setModalOpen(true) }

  const openEdit = (i: WishlistItem) => {
    setEditing(i)
    setForm({
      name: i.name, description: i.description ?? '', location: i.location ?? '',
      category: i.category, priority: i.priority, cost: moneyInput(i.estimated_cost_cents),
      url: i.url ?? '', photoUrl: i.photo_url, status: i.status,
    })
    setModalOpen(true)
  }

  const save = async () => {
    if (!form.name.trim()) { toast('Dê um nome ao desejo.', 'error'); return }
    const payload: Record<string, unknown> = {
      name: form.name.trim(), description: form.description.trim() || null,
      location: form.location.trim() || null, category: form.category,
      priority: form.priority, estimated_cost_cents: parseMoneyToCents(form.cost),
      url: form.url.trim() || null, photo_url: form.photoUrl, status: form.status,
    }
    try {
      if (editing) {
        await db.update('wishlists', editing.id, payload)
        toast('Desejo atualizado.')
      } else {
        await db.insert('wishlists', payload)
        toast('Desejo adicionado à lista.')
      }
      setModalOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error')
    }
  }

  const convert = async (item: WishlistItem, kind: 'outing' | 'trip') => {
    try {
      if (kind === 'outing') {
        const created = await db.insert<{ id: string }>('outings', {
          name: item.name, description: item.description, notes: null,
          address: item.location, lat: null, lng: null,
          starts_at: null, ends_at: null, budget_cents: item.estimated_cost_cents,
          cover_url: item.photo_url, transport: null, lodging: null,
          trip_id: null, status: 'planned',
        })
        await db.update('wishlists', item.id, { status: 'planned' })
        toast('Desejo transformado em passeio!')
        navigate(`/passeios/${created.id}`)
      } else {
        const created = await db.insert<{ id: string }>('trips', {
          name: item.name, description: item.description, destination: item.location,
          lat: null, lng: null, starts_at: null, ends_at: null,
          budget_cents: item.estimated_cost_cents, cover_url: item.photo_url, status: 'planned',
        })
        await db.update('wishlists', item.id, { status: 'planned' })
        toast('Desejo transformado em viagem!')
        navigate(`/viagens/${created.id}`)
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível converter.', 'error')
    }
  }

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Lista de desejos"
        subtitle="Experiências que vocês sonham em viver juntos — e o caminho para tirar do papel."
        action={<button onClick={openNew} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Novo desejo</button>}
      />

      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] p-1.5 pl-4 backdrop-blur transition focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/15 sm:max-w-xl">
        <Search className="h-5 w-5 shrink-0 text-accent" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar desejo…"
          className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-500"
          aria-label="Buscar na lista de desejos"
        />
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {([
          ['all', 'Todos'],
          ['wish', 'Desejados'],
          ['planned', 'Planejados'],
          ['done', 'Realizados'],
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

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-[400px] rounded-[30px]" />)}</div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<ListTodo className="h-7 w-7" />}
          title={items.length === 0 ? 'A lista está vazia (por enquanto)' : 'Nada nesta categoria'}
          description="Anotem os sonhos: a viagem dos sonhos, o restaurante famoso, o pôr do sol inesquecível. Depois, transformem em passeio ou viagem com um toque."
        >
          <button onClick={openNew} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Adicionar desejo</button>
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item, i) => {
            const pri = PRIORITY_META[item.priority]
            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="overflow-hidden rounded-[30px] border border-white/10 bg-surface shadow-[0_24px_60px_rgba(0,0,0,0.45)] transition hover:border-accent/35"
              >
                <div className="relative h-60">
                  {item.photo_url ? (
                    <img src={item.photo_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-surface2 to-surface3">
                      <ListTodo className="h-12 w-12 text-accent/60" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/10" />
                  <span className={cn('absolute left-4 top-4 rounded-full px-3 py-1.5 text-[11px] font-extrabold ring-1 backdrop-blur-xl', pri.cls)}>
                    {pri.label}
                  </span>
                  <span className={cn(glassPillCls, 'absolute left-4 top-[52px] px-2.5 py-1')}>
                    {STATUS_LABELS[item.status]}
                  </span>
                  <div className="absolute right-4 top-4 flex gap-2">
                    <button onClick={() => openEdit(item)} className={circleBtnCls} aria-label="Editar desejo" title="Editar desejo">
                      <Pencil className="h-4.5 w-4.5" />
                    </button>
                    <button onClick={() => setDeleting(item)} className={cn(circleBtnCls, 'hover:bg-danger/25')} aria-label="Excluir desejo" title="Excluir desejo">
                      <Trash2 className="h-4.5 w-4.5" />
                    </button>
                  </div>

                  {/* Barra de preço sobre a foto — referência */}
                  <div className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-2 rounded-full border border-white/12 bg-black/45 p-1.5 backdrop-blur-xl">
                    <button
                      onClick={() => void db.update('wishlists', item.id, { status: item.status === 'done' ? 'wish' : 'done' })}
                      title={item.status === 'done' ? 'Reabrir desejo' : 'Marcar como realizado'}
                      aria-label={item.status === 'done' ? 'Reabrir desejo' : 'Marcar como realizado'}
                      className={cn(
                        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-95',
                        item.status === 'done'
                          ? 'bg-success text-white shadow-[0_10px_24px_rgba(34,197,94,0.35)]'
                          : 'bg-gradient-to-br from-accent to-accentsoft text-[#06101f] shadow-[0_10px_24px_rgba(169,199,255,0.35)] hover:brightness-105'
                      )}
                    >
                      <Check className="h-5 w-5" />
                    </button>
                    <span className="min-w-0 flex-1 text-center">
                      <span className="block truncate text-base font-extrabold tracking-tight text-white">
                        {item.estimated_cost_cents > 0 ? brl(item.estimated_cost_cents) : 'a combinar'}
                      </span>
                      <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">custo estimado</span>
                    </span>
                    <button
                      onClick={() => openEdit(item)}
                      aria-label="Abrir e editar desejo"
                      title="Abrir e editar"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/10 transition hover:bg-white/20 active:scale-95"
                    >
                      <ArrowRight className="h-5 w-5" />
                    </button>
                  </div>
                </div>
                <div className="p-4 sm:p-5">
                  <h3 className="line-clamp-2 text-lg font-extrabold tracking-tight text-white">{item.name}</h3>
                  {item.location && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-300"><MapPin className="h-4 w-4 shrink-0 text-accent" /> {item.location}</p>
                  )}
                  <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{item.category}</p>
                  {item.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">{item.description}</p>}

                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3.5 py-2 text-xs font-bold text-slate-100 ring-1 ring-white/10 transition hover:bg-white/[0.11]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-accent" /> Ver referência
                    </a>
                  )}

                  {item.status !== 'done' && (
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button onClick={() => void convert(item, 'outing')} className={btnVariant('soft')}><Footprints className="h-4 w-4" /> Virar passeio</button>
                      <button onClick={() => void convert(item, 'trip')} className={btnVariant('primary')}><Plane className="h-4 w-4" /> Virar viagem</button>
                    </div>
                  )}
                </div>
              </motion.article>
            )
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar desejo' : 'Novo desejo'} wide>
        <div className="space-y-4">
          <PhotoUpload value={form.photoUrl} onChange={(u) => setForm({ ...form, photoUrl: u })} label="Foto" />
          <Field label="Nome do desejo">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Aurora boreal na Islândia" className={inputCls} autoFocus />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Local">
              <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Onde vocês querem viver isso?" className={inputCls} />
            </Field>
            <Field label="Categoria">
              <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Ex.: Viagem internacional" className={inputCls} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Prioridade">
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as WishlistItem['priority'] })} className={inputCls}>
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </select>
            </Field>
            <Field label="Custo estimado (R$)">
              <input inputMode="decimal" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="0,00" className={inputCls} />
            </Field>
            <Field label="Status">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as WishlistItem['status'] })} className={inputCls}>
                <option value="wish">Desejado</option>
                <option value="planned">Planejado</option>
                <option value="done">Realizado</option>
              </select>
            </Field>
          </div>
          <Field label="Link externo (opcional)">
            <input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" className={inputCls} />
          </Field>
          <Field label="Descrição">
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="Por que esse sonho é especial para vocês?" className={inputCls} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <button onClick={() => setModalOpen(false)} className={btnVariant('ghost')}>Cancelar</button>
            <button onClick={() => void save()} className={btnVariant('primary')}>{editing ? 'Salvar alterações' : 'Adicionar desejo'}</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Excluir desejo"
        description={`“${deleting?.name}” sairá da lista de desejos de vocês.`}
        confirmLabel="Excluir desejo"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) void db.remove('wishlists', deleting.id).then(() => toast('Desejo excluído.'))
          setDeleting(null)
        }}
      />
    </div>
  )
}
