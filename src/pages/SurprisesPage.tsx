import { useMemo, useState } from 'react'
import {
  CalendarClock, Eye, EyeOff, Gift, Lock, MapPin, Plus, ShieldCheck, Sparkles, Trash2,
} from 'lucide-react'
import { useApp, useNow, useTable } from '../contexts/AppContext'
import {
  Card, ConfirmDialog, EmptyState, Field, Modal, SectionTitle, btnVariant, inputCls,
} from '../components/ui'
import type { Surprise } from '../lib/types'
import { countdownTo, fmtDateTime, fromDateTimeLocalValue, toDateTimeLocalValue } from '../lib/format'
import { cn } from '../lib/cn'

interface FormState {
  visibleTitle: string
  visibleMessage: string
  happensAt: string
  revealAt: string
  hiddenTitle: string
  hiddenDescription: string
  location: string
  notes: string
}

const emptyForm = (): FormState => {
  const d = new Date()
  d.setDate(d.getDate() + 7)
  d.setHours(20, 0, 0, 0)
  const iso = toDateTimeLocalValue(d.toISOString())
  return {
    visibleTitle: 'Algo especial está sendo preparado…',
    visibleMessage: 'Confie no plano. Só apareça no horário combinado.',
    happensAt: iso, revealAt: iso,
    hiddenTitle: '', hiddenDescription: '', location: '', notes: '',
  }
}

export default function SurprisesPage() {
  const { db, toast, user, partner } = useApp()
  const now = useNow(1000)
  const { rows: surprises, loading } = useTable('surprises')
  // A camada de dados (e o RLS em produção) só devolve detalhes visíveis:
  // os seus, ou os já revelados. O parceiro NUNCA recebe os ocultos antes da hora.
  const { rows: details } = useTable('surprise_details')

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm())
  const [deleting, setDeleting] = useState<Surprise | null>(null)
  const [saving, setSaving] = useState(false)

  const detailFor = (surpriseId: string) => details.find((d) => d.surprise_id === surpriseId)

  const sorted = useMemo(
    () => [...surprises].sort((a, b) => String(a.happens_at ?? a.reveal_at).localeCompare(String(b.happens_at ?? b.reveal_at))),
    [surprises]
  )

  const create = async () => {
    if (!form.hiddenTitle.trim()) { toast('Dê um título oculto para a surpresa (só você vê).', 'error'); return }
    setSaving(true)
    try {
      const happensISO = fromDateTimeLocalValue(form.happensAt)
      const revealISO = fromDateTimeLocalValue(form.revealAt) ?? happensISO
      // 1) Linha pública (teaser) — visível para os dois.
      const surprise = await db.insert<Surprise & { id: string }>('surprises', {
        visible_title: form.visibleTitle.trim() || 'Uma surpresa está a caminho',
        visible_message: form.visibleMessage.trim() || null,
        reveal_at: revealISO,
        happens_at: happensISO,
        event_id: null,
      })
      // 2) Detalhes PROTEGIDOS — RLS garante que só o criador (e o parceiro após a revelação) leia.
      await db.insert('surprise_details', {
        surprise_id: surprise.id,
        hidden_title: form.hiddenTitle.trim(),
        hidden_description: form.hiddenDescription.trim() || null,
        location: form.location.trim() || null,
        notes: form.notes.trim() || null,
      })
      // 3) Evento teaser no calendário (sem nenhum detalhe oculto).
      if (happensISO) {
        const ev = await db.insert<{ id: string }>('events', {
          title: form.visibleTitle.trim() || 'Surpresa',
          description: form.visibleMessage.trim() || null,
          category: 'surpresa', color: '#8B5CF6',
          starts_at: happensISO, ends_at: null,
          location: null, lat: null, lng: null,
          status: 'planned', recurrence: 'none', recurrence_until: null, reminder_minutes: 60,
        })
        await db.update('surprises', surprise.id, { event_id: ev.id })
      }
      if (partner) {
        await db.notifyPartner(
          'surprise', 'Você recebeu uma surpresa',
          form.visibleMessage.trim() || 'Há algo sendo preparado para vocês dois.',
          '/surpresas'
        )
      }
      toast('Surpresa criada! Os detalhes ficam guardados só com você.')
      setModalOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível criar a surpresa.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    try {
      const myDetail = detailFor(deleting.id)
      if (myDetail) await db.remove('surprise_details', myDetail.id)
      if (deleting.event_id) await db.remove('events', deleting.event_id)
      await db.remove('surprises', deleting.id)
      toast('Surpresa excluída.')
    } catch {
      toast('Não foi possível excluir.', 'error')
    }
    setDeleting(null)
  }

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Modo surpresa"
        subtitle="Planeje algo especial sem estragar a graça: o parceiro vê só o teaser."
        action={<button onClick={() => { setForm(emptyForm()); setModalOpen(true) }} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Nova surpresa</button>}
      />

      <div className="flex items-start gap-3 rounded-3xl border border-violet-400/30 bg-violet-500/10 p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" />
        <p className="text-sm leading-relaxed text-violet-100">
          <strong>Proteção no servidor:</strong> os detalhes ocultos ficam na tabela{' '}
          <code className="rounded bg-black/30 px-1 py-0.5 text-xs">surprise_details</code> com RLS ativa.
          Antes da revelação, as consultas do seu parceiro simplesmente <em>não retornam</em> essas linhas —
          nada de esconder só na interface.
        </p>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">{[0, 1].map((i) => <div key={i} className="skeleton h-52 rounded-3xl" />)}</div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<Gift className="h-7 w-7" />}
          title="Nenhuma surpresa por enquanto"
          description="Crie uma surpresa: defina o que o parceiro pode ver, quando acontece e quando os detalhes são revelados."
        >
          <button onClick={() => { setForm(emptyForm()); setModalOpen(true) }} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Criar surpresa</button>
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {sorted.map((s) => {
            const mine = s.created_by === user?.id
            const detail = detailFor(s.id)
            const revealed = new Date(s.reveal_at).getTime() <= now.getTime()
            const cd = countdownTo(s.reveal_at, now)
            const canSeeDetail = mine || (revealed && !!detail)
            return (
              <Card key={s.id} className="relative overflow-hidden p-5">
                <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-violet-500/15 blur-3xl" />
                <div className="relative">
                  <div className="flex items-center justify-between">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-300">
                      <Sparkles className="h-4 w-4" /> {mine ? 'Surpresa que você criou' : 'Surpresa para você'}
                    </p>
                    {mine && (
                      <button onClick={() => setDeleting(s)} className="rounded-lg p-1.5 text-mut transition hover:bg-danger/15 hover:text-red-300" aria-label="Excluir surpresa">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-white">{s.visible_title}</h3>
                  {s.visible_message && <p className="mt-1 text-sm text-slate-300">{s.visible_message}</p>}
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-mut">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Acontece em {fmtDateTime(s.happens_at ?? s.reveal_at)}
                  </p>

                  {canSeeDetail && detail ? (
                    <div className="mt-4 rounded-2xl border border-success/30 bg-success/10 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                        <Eye className="h-4 w-4" /> {revealed && !mine ? 'Revelada! 🎉' : 'Detalhes (visíveis só para você)'}
                      </p>
                      <h4 className="mt-2 font-bold text-white">{detail.hidden_title}</h4>
                      {detail.hidden_description && <p className="mt-1 text-sm leading-relaxed text-slate-200">{detail.hidden_description}</p>}
                      {detail.location && (
                        <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-200"><MapPin className="h-4 w-4 text-primary" /> {detail.location}</p>
                      )}
                      {detail.notes && <p className="mt-1.5 text-sm text-slate-400"><strong className="text-slate-200">Notas:</strong> {detail.notes}</p>}
                    </div>
                  ) : (
                    <div className="mt-4 rounded-2xl border border-dashed border-violet-400/40 bg-black/20 p-4 text-center">
                      <Lock className="mx-auto h-6 w-6 text-violet-300" />
                      <p className="mt-2 text-sm font-semibold text-violet-100">Detalhes guardados a sete chaves</p>
                      <p className="mt-0.5 text-xs text-mut">
                        Revelação em {cd.days}d {String(cd.hours).padStart(2, '0')}h {String(cd.minutes).padStart(2, '0')}min
                      </p>
                    </div>
                  )}

                  {mine && !revealed && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-mut">
                      <EyeOff className="h-3.5 w-3.5" /> Seu parceiro só vê o teaser acima — nenhum detalhe oculto é enviado para o aparelho dele.
                    </p>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Criar surpresa" wide>
        <div className="space-y-5">
          <div className="rounded-2xl border border-line bg-surface2/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">O que o parceiro verá</p>
            <div className="mt-3 space-y-3">
              <Field label="Título visível">
                <input value={form.visibleTitle} onChange={(e) => setForm({ ...form, visibleTitle: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Mensagem de apresentação">
                <input value={form.visibleMessage} onChange={(e) => setForm({ ...form, visibleMessage: e.target.value })} className={inputCls} />
              </Field>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quando acontece">
              <input type="datetime-local" value={form.happensAt} onChange={(e) => setForm({ ...form, happensAt: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Revelar detalhes em">
              <input type="datetime-local" value={form.revealAt} onChange={(e) => setForm({ ...form, revealAt: e.target.value })} className={inputCls} />
            </Field>
          </div>

          <div className="rounded-2xl border border-violet-400/30 bg-violet-500/[0.07] p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-300">
              <Lock className="h-4 w-4" /> Informações ocultas (só você lê)
            </p>
            <div className="mt-3 space-y-3">
              <Field label="Título oculto">
                <input value={form.hiddenTitle} onChange={(e) => setForm({ ...form, hiddenTitle: e.target.value })} placeholder="Ex.: Jantar surpresa à luz de velas" className={inputCls} />
              </Field>
              <Field label="Descrição oculta">
                <textarea value={form.hiddenDescription} onChange={(e) => setForm({ ...form, hiddenDescription: e.target.value })} rows={3} placeholder="O plano completo, sem spoilers…" className={inputCls} />
              </Field>
              <Field label="Local oculto">
                <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Onde vai ser?" className={inputCls} />
              </Field>
              <Field label="Notas privadas">
                <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} placeholder="Lembretes só seus (o que levar, código da reserva…)" className={inputCls} />
              </Field>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button onClick={() => setModalOpen(false)} className={btnVariant('ghost')}>Cancelar</button>
            <button onClick={() => void create()} disabled={saving} className={cn(btnVariant('primary'), 'bg-violet-600 hover:bg-violet-500 shadow-violet-600/25')}>
              {saving ? 'Guardando…' : 'Criar surpresa'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Excluir surpresa"
        description="A surpresa, seus detalhes ocultos e o evento teaser no calendário serão excluídos."
        confirmLabel="Excluir surpresa"
        onCancel={() => setDeleting(null)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
