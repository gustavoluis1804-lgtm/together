import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Heart, ImagePlus, LayoutGrid, MapPin, MessageCircle, Plus, Send, Trash2, X,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import {
  Avatar, ConfirmDialog, EmptyState, Field, Modal, PhotoUpload, PlaceSearchInput,
  SectionTitle, btnVariant, inputCls,
} from '../components/ui'
import type { Memory } from '../lib/types'
import { fmtDateShort, timeAgo } from '../lib/format'
import { cn } from '../lib/cn'

interface FormState {
  photoUrl: string | null
  caption: string
  takenAt: string
  location: string
  outingId: string
  tripId: string
}

const emptyForm = (): FormState => ({
  photoUrl: null, caption: '', takenAt: new Date().toISOString().slice(0, 10),
  location: '', outingId: '', tripId: '',
})

export default function MemoriesPage() {
  const { db, toast, user, members } = useApp()
  const { rows: memories, loading } = useTable('memories')
  const { rows: comments } = useTable('memory_comments')
  const { rows: outings } = useTable('outings')
  const { rows: trips } = useTable('trips')

  const [view, setView] = useState<'gallery' | 'timeline'>('gallery')
  const [tripFilter, setTripFilter] = useState<string>('all')
  const [outingFilter, setOutingFilter] = useState<string>('all')
  const [selected, setSelected] = useState<Memory | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [commentText, setCommentText] = useState('')
  const [deleting, setDeleting] = useState<Memory | null>(null)

  const memberName = (id: string) => members.find((m) => m.id === id)?.display_name ?? ''
  const memberAvatar = (id: string) => members.find((m) => m.id === id)?.avatar_url

  const visible = useMemo(
    () =>
      memories
        .filter((m) => tripFilter === 'all' || m.trip_id === tripFilter)
        .filter((m) => outingFilter === 'all' || m.outing_id === outingFilter)
        .sort((a, b) => String(b.taken_at ?? b.created_at).localeCompare(String(a.taken_at ?? a.created_at))),
    [memories, tripFilter, outingFilter]
  )

  const openNew = () => { setForm(emptyForm()); setModalOpen(true) }

  const save = async () => {
    if (!form.photoUrl) { toast('Envie uma foto para a memória.', 'error'); return }
    try {
      await db.insert('memories', {
        photo_url: form.photoUrl,
        caption: form.caption.trim() || null,
        taken_at: form.takenAt || null,
        location: form.location.trim() || null,
        outing_id: form.outingId || null,
        trip_id: form.tripId || null,
      })
      toast('Memória guardada.')
      setModalOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error')
    }
  }

  const addComment = async () => {
    if (!selected || !commentText.trim()) return
    await db.insert('memory_comments', {
      memory_id: selected.id, user_id: user?.id, body: commentText.trim(),
    })
    setCommentText('')
  }

  const selectedComments = selected
    ? comments.filter((c) => c.memory_id === selected.id).sort((a, b) => a.created_at.localeCompare(b.created_at))
    : []

  const commentCount = (memoryId: string) => comments.filter((c) => c.memory_id === memoryId).length

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Memórias"
        subtitle="A galeria e a linha do tempo da história de vocês."
        action={
          <div className="flex gap-2">
            <div className="flex rounded-2xl border border-line bg-surface p-1">
              <button
                onClick={() => setView('gallery')}
                className={cn('inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition', view === 'gallery' ? 'bg-primary text-white' : 'text-mut hover:text-white')}
              >
                <LayoutGrid className="h-4 w-4" /> <span className="hidden sm:inline">Galeria</span>
              </button>
              <button
                onClick={() => setView('timeline')}
                className={cn('inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition', view === 'timeline' ? 'bg-primary text-white' : 'text-mut hover:text-white')}
              >
                <Heart className="h-4 w-4" /> <span className="hidden sm:inline">Linha do tempo</span>
              </button>
            </div>
            <button onClick={openNew} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Memória</button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        <select value={tripFilter} onChange={(e) => setTripFilter(e.target.value)} className="w-auto rounded-xl border border-line bg-surface2 px-3 py-2 text-sm text-slate-100 outline-none focus:border-primary">
          <option value="all">Todas as viagens</option>
          {trips.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select value={outingFilter} onChange={(e) => setOutingFilter(e.target.value)} className="w-auto rounded-xl border border-line bg-surface2 px-3 py-2 text-sm text-slate-100 outline-none focus:border-primary">
          <option value="all">Todos os passeios</option>
          {outings.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-72 rounded-3xl" />)}</div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<ImagePlus className="h-7 w-7" />}
          title="Nenhuma memória ainda"
          description="Envie fotos dos momentos de vocês, com legenda, data e lugar. Vincule à viagem ou passeio para relembrar depois."
        >
          <button onClick={openNew} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Adicionar memória</button>
        </EmptyState>
      ) : view === 'gallery' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((m, i) => (
            <motion.button
              key={m.id}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.04 }}
              onClick={() => setSelected(m)}
              className="group relative overflow-hidden rounded-3xl border border-line text-left shadow-xl shadow-black/25"
            >
              <img src={m.photo_url} alt="" className="h-64 w-full object-cover transition duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4">
                {m.caption && <p className="line-clamp-2 text-sm font-medium text-white">{m.caption}</p>}
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-300">
                  <span>{fmtDateShort(m.taken_at)}</span>
                  {m.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {m.location}</span>}
                  <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3" /> {commentCount(m.id)}</span>
                </p>
              </div>
            </motion.button>
          ))}
        </div>
      ) : (
        <div className="relative ml-3 space-y-6 border-l-2 border-line pl-8">
          {visible.map((m) => (
            <div key={m.id} className="relative">
              <span className="absolute -left-[41px] top-7 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white ring-4 ring-bg">
                <Heart className="h-3.5 w-3.5 fill-current" />
              </span>
              <button
                onClick={() => setSelected(m)}
                className="group grid w-full overflow-hidden rounded-3xl border border-line bg-surface text-left shadow-xl shadow-black/20 transition hover:border-primary/40 sm:grid-cols-[240px_1fr]"
              >
                <img src={m.photo_url} alt="" className="h-48 w-full object-cover transition duration-500 group-hover:scale-105 sm:h-full" />
                <div className="p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">{fmtDateShort(m.taken_at)}</p>
                  <h3 className="mt-1 font-bold text-white">{m.caption ?? 'Momento especial'}</h3>
                  {m.location && <p className="mt-1 flex items-center gap-1.5 text-sm text-mut"><MapPin className="h-4 w-4 text-primary" /> {m.location}</p>}
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <MessageCircle className="h-3.5 w-3.5" /> {commentCount(m.id)} comentários • por {memberName(m.created_by)}
                  </p>
                </div>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Nova memória */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Nova memória" wide>
        <div className="space-y-4">
          <PhotoUpload value={form.photoUrl} onChange={(u) => setForm({ ...form, photoUrl: u })} label="Fotografia" />
          <Field label="Legenda">
            <textarea value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} rows={2} placeholder="O que esta foto significa para vocês?" className={inputCls} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Data">
              <input type="date" value={form.takenAt} onChange={(e) => setForm({ ...form, takenAt: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Local">
              <PlaceSearchInput
                value={form.location}
                onChange={(v) => setForm({ ...form, location: v })}
                onSelect={(p) => setForm((f) => ({ ...f, location: p.address }))}
                placeholder="Onde foi?"
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Viagem associada (opcional)">
              <select value={form.tripId} onChange={(e) => setForm({ ...form, tripId: e.target.value })} className={inputCls}>
                <option value="">Nenhuma</option>
                {trips.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
            <Field label="Passeio associado (opcional)">
              <select value={form.outingId} onChange={(e) => setForm({ ...form, outingId: e.target.value })} className={inputCls}>
                <option value="">Nenhum</option>
                {outings.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button onClick={() => setModalOpen(false)} className={btnVariant('ghost')}>Cancelar</button>
            <button onClick={() => void save()} className={btnVariant('primary')}>Guardar memória</button>
          </div>
        </div>
      </Modal>

      {/* Detalhe da memória */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-6"
            onClick={() => setSelected(null)}
          >
            <motion.div
              initial={{ y: 32, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-3xl"
            >
              <div className="relative">
                <img src={selected.photo_url} alt="" className="max-h-[58vh] w-full object-cover" />
                <button
                  onClick={() => setSelected(null)}
                  className="absolute right-4 top-4 rounded-full bg-black/60 p-2 text-white backdrop-blur transition hover:bg-black/80"
                  aria-label="Fechar"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    {selected.caption && <p className="text-base font-medium leading-relaxed text-white">{selected.caption}</p>}
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 text-xs text-mut">
                      <span>{fmtDateShort(selected.taken_at)}</span>
                      {selected.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3 text-primary" /> {selected.location}</span>}
                      <span>por {memberName(selected.created_by)}</span>
                    </p>
                  </div>
                  <button
                    onClick={() => setDeleting(selected)}
                    className="rounded-lg p-2 text-mut transition hover:bg-danger/15 hover:text-red-300"
                    aria-label="Excluir memória"
                  >
                    <Trash2 className="h-4.5 w-4.5" />
                  </button>
                </div>

                <div className="mt-5 border-t border-line pt-4">
                  <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                    <MessageCircle className="h-4 w-4 text-primary" /> Comentários ({selectedComments.length})
                  </h4>
                  <ul className="space-y-3">
                    {selectedComments.map((c) => (
                      <li key={c.id} className="flex gap-2.5">
                        <Avatar src={memberAvatar(c.user_id)} name={memberName(c.user_id)} size={32} />
                        <div className="flex-1 rounded-2xl bg-surface2 px-3.5 py-2.5">
                          <p className="text-xs font-bold text-white">{memberName(c.user_id)} <span className="font-normal text-slate-500">• {timeAgo(c.created_at)}</span></p>
                          <p className="text-sm text-slate-200">{c.body}</p>
                        </div>
                        {c.user_id === user?.id && (
                          <button onClick={() => void db.remove('memory_comments', c.id)} className="self-center rounded-lg p-1.5 text-slate-600 transition hover:text-red-300" aria-label="Excluir comentário">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </li>
                    ))}
                    {selectedComments.length === 0 && <p className="text-sm text-mut">Seja o primeiro a comentar nesta memória.</p>}
                  </ul>
                  <div className="mt-4 flex gap-2">
                    <input
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') void addComment() }}
                      placeholder="Escreva um comentário carinhoso…"
                      className={inputCls}
                    />
                    <button onClick={() => void addComment()} className={btnVariant('primary')} aria-label="Enviar comentário">
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={!!deleting}
        title="Excluir memória"
        description="A foto e seus comentários serão excluídos do espaço compartilhado."
        confirmLabel="Excluir memória"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            void db.remove('memories', deleting.id).then(() => {
              toast('Memória excluída.')
              setSelected(null)
            })
          }
          setDeleting(null)
        }}
      />
    </div>
  )
}
