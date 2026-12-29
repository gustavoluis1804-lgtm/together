import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowRightLeft, CheckCircle2, Pencil, PiggyBank, Plus, Receipt,
  Search, Trash2, TrendingDown, TrendingUp, Wallet,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import {
  Avatar, Card, ConfirmDialog, EmptyState, Field, Modal, PhotoUpload,
  SectionTitle, btnVariant, inputCls, labelCls,
} from '../components/ui'
import type { Expense, SplitMode } from '../lib/types'
import {
  EXPENSE_CATEGORIES, computeBalances, computeShares, suggestSettlements, totalByCategory,
} from '../lib/finance'
import { brl, fmtDateShort, parseMoneyToCents, toDateInputValue } from '../lib/format'
import { moneyInput } from './TripsPage'
import { cn } from '../lib/cn'

const SPLIT_MODE_LABELS: Record<SplitMode, string> = {
  equal: 'Igualitária',
  custom: 'Personalizada',
  payer: 'Quem pagou',
}

const CATEGORY_COLORS = ['#3985F5', '#2DD4BF', '#F59E0B', '#EC4899', '#A78BFA', '#22C55E', '#FB7185', '#94A3B8']

interface FormState {
  description: string
  category: string
  amount: string
  paidAt: string
  paidBy: string
  status: 'paid' | 'pending'
  splitMode: SplitMode
  customShares: Record<string, string>
  outingId: string
  tripId: string
  receiptUrl: string | null
}

export default function FinancePage() {
  const { db, toast, user, members, partner } = useApp()
  const { rows: expenses } = useTable('expenses')
  const { rows: splits } = useTable('expense_splits')
  const { rows: outings } = useTable('outings')
  const { rows: trips } = useTable('trips')
  const [searchParams, setSearchParams] = useSearchParams()

  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending'>('all')
  const [linkFilter, setLinkFilter] = useState<{ type: 'outing' | 'trip'; id: string; label: string } | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [form, setForm] = useState<FormState | null>(null)
  const [deleting, setDeleting] = useState<Expense | null>(null)
  const [saving, setSaving] = useState(false)

  const memberIds = useMemo(() => members.map((m) => m.id), [members])
  const memberName = (id: string) => members.find((m) => m.id === id)?.display_name.split(' ')[0] ?? '—'
  const memberAvatar = (id: string) => members.find((m) => m.id === id)?.avatar_url

  // Parâmetros vindos de outras páginas (?novo=1&passeio=… / ?viagem=… / ?passeio=…)
  useEffect(() => {
    const outingId = searchParams.get('passeio')
    const tripId = searchParams.get('viagem')
    if (outingId && !searchParams.get('novo')) {
      const o = outings.find((x) => x.id === outingId)
      if (o) setLinkFilter({ type: 'outing', id: o.id, label: o.name })
    }
    if (tripId && !searchParams.get('novo')) {
      const t = trips.find((x) => x.id === tripId)
      if (t) setLinkFilter({ type: 'trip', id: t.id, label: t.name })
    }
    if (searchParams.get('novo') === '1') {
      openNew(outingId ?? '', tripId ?? '')
      setSearchParams({}, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, outings, trips])

  const summary = useMemo(() => {
    const paid = expenses.filter((e) => e.status === 'paid')
    const totalPaid = paid.reduce((a, e) => a + e.amount_cents, 0)
    const totalPending = expenses.filter((e) => e.status === 'pending').reduce((a, e) => a + e.amount_cents, 0)
    const plannedBudget =
      outings.filter((o) => o.status === 'planned').reduce((a, o) => a + o.budget_cents, 0) +
      trips.filter((t) => t.status === 'planned').reduce((a, t) => a + t.budget_cents, 0)
    const balances = computeBalances(expenses, splits, memberIds)
    const settlements = suggestSettlements(balances)
    return { totalPaid, totalPending, plannedBudget, balances, settlements }
  }, [expenses, splits, outings, trips, memberIds])

  const byCategory = useMemo(() => totalByCategory(expenses), [expenses])
  const maxCategory = byCategory[0]?.cents ?? 1

  const visible = expenses
    .filter((e) => (linkFilter ? (linkFilter.type === 'outing' ? e.outing_id === linkFilter.id : e.trip_id === linkFilter.id) : true))
    .filter((e) => categoryFilter === 'all' || e.category === categoryFilter)
    .filter((e) => statusFilter === 'all' || e.status === statusFilter)
    .filter((e) => !query.trim() || e.description.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at))

  const openNew = (outingId = '', tripId = '') => {
    setEditing(null)
    setForm({
      description: '', category: 'Alimentação', amount: '', paidAt: toDateInputValue(new Date()),
      paidBy: user?.id ?? '', status: 'paid', splitMode: 'equal',
      customShares: Object.fromEntries(memberIds.map((id) => [id, ''])),
      outingId, tripId, receiptUrl: null,
    })
    setModalOpen(true)
  }

  const openEdit = (e: Expense) => {
    setEditing(e)
    const mySplits = splits.filter((s) => s.expense_id === e.id)
    setForm({
      description: e.description, category: e.category, amount: moneyInput(e.amount_cents),
      paidAt: e.paid_at, paidBy: e.paid_by, status: e.status, splitMode: e.split_mode,
      customShares: Object.fromEntries(
        memberIds.map((id) => [id, moneyInput(mySplits.find((s) => s.user_id === id)?.share_cents ?? 0)])
      ),
      outingId: e.outing_id ?? '', tripId: e.trip_id ?? '', receiptUrl: e.receipt_url,
    })
    setModalOpen(true)
  }

  const save = async () => {
    if (!form) return
    const amountCents = parseMoneyToCents(form.amount)
    if (!form.description.trim()) { toast('Descreva a despesa.', 'error'); return }
    if (amountCents <= 0) { toast('Informe um valor maior que zero.', 'error'); return }

    let shares
    if (form.splitMode === 'custom') {
      const custom = memberIds.map((id) => ({
        userId: id,
        shareCents: parseMoneyToCents(form.customShares[id] ?? ''),
      }))
      const sum = custom.reduce((a, s) => a + s.shareCents, 0)
      if (sum !== amountCents) {
        toast(`A divisão personalizada soma ${brl(sum)}, mas o total é ${brl(amountCents)}. Ajuste os valores.`, 'error')
        return
      }
      shares = custom.filter((s) => s.shareCents > 0)
    } else {
      shares = computeShares(amountCents, form.splitMode, memberIds)
    }

    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        description: form.description.trim(),
        category: form.category,
        amount_cents: amountCents,
        paid_at: form.paidAt,
        paid_by: form.paidBy,
        status: form.status,
        split_mode: form.splitMode,
        outing_id: form.outingId || null,
        trip_id: form.tripId || null,
        receipt_url: form.receiptUrl,
      }
      let expenseId: string
      if (editing) {
        await db.update('expenses', editing.id, payload)
        expenseId = editing.id
        const old = splits.filter((s) => s.expense_id === expenseId)
        for (const s of old) await db.remove('expense_splits', s.id)
        toast('Despesa atualizada.')
      } else {
        const created = await db.insert<Expense & { id: string }>('expenses', payload)
        expenseId = created.id
        toast('Despesa registrada.')
        if (partner) {
          await db.notifyPartner('expense', 'Nova despesa registrada', `“${form.description.trim()}” — ${brl(amountCents)}.`, '/financas')
        }
      }
      for (const s of shares) {
        await db.insert('expense_splits', { expense_id: expenseId, user_id: s.userId, share_cents: s.shareCents })
      }
      setModalOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const doDelete = async () => {
    if (!deleting) return
    try {
      for (const s of splits.filter((x) => x.expense_id === deleting.id)) {
        await db.remove('expense_splits', s.id)
      }
      await db.remove('expenses', deleting.id)
      toast('Despesa excluída.')
    } catch {
      toast('Não foi possível excluir.', 'error')
    }
    setDeleting(null)
  }

  const markPaid = async (e: Expense) => {
    await db.update('expenses', e.id, { status: 'paid' })
    toast('Despesa marcada como paga.')
  }

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Finanças"
        subtitle="Orçamento, despesas e o acerto de contas entre vocês dois — sem planilha."
        action={<button onClick={() => openNew()} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Nova despesa</button>}
      />

      {linkFilter && (
        <div className="flex items-center gap-2 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm text-sky-100">
          <Receipt className="h-4 w-4 text-primary" />
          Mostrando despesas de “{linkFilter.label}”
          <button onClick={() => setLinkFilter(null)} className="ml-auto font-semibold text-primary hover:underline">Limpar filtro</button>
        </div>
      )}

      {/* Resumo */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-mut"><Wallet className="h-4 w-4 text-primary" /> Total gasto</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{brl(summary.totalPaid)}</p>
          <p className="text-xs text-mut">despesas pagas</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-mut"><CheckCircle2 className="h-4 w-4 text-warning" /> Pendentes</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{brl(summary.totalPending)}</p>
          <p className="text-xs text-mut">aguardando pagamento</p>
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-mut"><PiggyBank className="h-4 w-4 text-success" /> Orçamento planejado</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{brl(summary.plannedBudget)}</p>
          <p className="text-xs text-mut">viagens e passeios futuros</p>
        </Card>
        <Card className="relative overflow-hidden p-5">
          <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-primary/20 blur-3xl" />
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-mut"><ArrowRightLeft className="h-4 w-4 text-primary" /> Acerto de contas</p>
          {summary.settlements.length === 0 ? (
            <p className="mt-2 text-lg font-bold text-success">Tudo acertado ✓</p>
          ) : (
            <div className="mt-2 space-y-1">
              {summary.settlements.map((s, i) => (
                <p key={i} className="text-sm text-slate-200">
                  <strong className="text-white">{memberName(s.fromUserId)}</strong> paga{' '}
                  <strong className="text-warning">{brl(s.amountCents)}</strong> para{' '}
                  <strong className="text-white">{memberName(s.toUserId)}</strong>
                </p>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        {/* Saldos por integrante */}
        <Card className="p-5 xl:col-span-2">
          <h3 className="font-bold text-white">Quem pagou o quê</h3>
          <div className="mt-4 space-y-4">
            {members.map((m) => {
              const b = summary.balances.get(m.id)
              const paid = b?.paidCents ?? 0
              const owed = b?.owedCents ?? 0
              const net = b?.netCents ?? 0
              const max = Math.max(paid, owed, 1)
              return (
                <div key={m.id}>
                  <div className="flex items-center gap-2.5">
                    <Avatar src={m.avatar_url} name={m.display_name} size={34} />
                    <p className="flex-1 truncate font-semibold text-white">
                      {m.display_name.split(' ')[0]}
                      {m.id === user?.id && <span className="ml-1.5 text-xs font-medium text-primary">(você)</span>}
                    </p>
                    <span className={cn('inline-flex items-center gap-1 text-sm font-bold', net > 0 ? 'text-success' : net < 0 ? 'text-warning' : 'text-slate-400')}>
                      {net > 0 ? <TrendingUp className="h-4 w-4" /> : net < 0 ? <TrendingDown className="h-4 w-4" /> : null}
                      {net === 0 ? 'zerado' : `${net > 0 ? '+' : '−'}${brl(Math.abs(net))}`}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 pl-[44px] text-xs text-mut">
                    <div className="flex items-center gap-2">
                      <span className="w-14">Pagou</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface2">
                        <div className="h-full rounded-full bg-success" style={{ width: `${(paid / max) * 100}%` }} />
                      </div>
                      <span className="w-20 text-right font-semibold text-slate-300">{brl(paid)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-14">Parte dele</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface2">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(owed / max) * 100}%` }} />
                      </div>
                      <span className="w-20 text-right font-semibold text-slate-300">{brl(owed)}</span>
                    </div>
                  </div>
                </div>
              )
            })}
            {members.length === 0 && <p className="text-sm text-mut">—</p>}
          </div>

          <h3 className="mt-6 border-t border-line pt-4 font-bold text-white">Gastos por categoria</h3>
          {byCategory.length === 0 ? (
            <p className="mt-2 text-sm text-mut">Nenhuma despesa ainda.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {byCategory.map((c, i) => (
                <li key={c.category}>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-300">{c.category}</span>
                    <span className="font-semibold text-white">{brl(c.cents)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface2">
                    <div className="h-full rounded-full" style={{ width: `${(c.cents / maxCategory) * 100}%`, background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Lista */}
        <div className="space-y-3 xl:col-span-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar despesa…" className={cn(inputCls, 'pl-10')} />
            </div>
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-auto rounded-xl border border-line bg-surface2 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-primary">
              <option value="all">Todas as categorias</option>
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | 'paid' | 'pending')} className="w-auto rounded-xl border border-line bg-surface2 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-primary">
              <option value="all">Todas</option>
              <option value="paid">Pagas</option>
              <option value="pending">Pendentes</option>
            </select>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={<Receipt className="h-7 w-7" />}
              title="Nenhuma despesa por aqui"
              description="Registre gastos de viagens e passeios, escolha quem pagou e como dividir. O acerto é calculado automaticamente."
            >
              <button onClick={() => openNew()} className={btnVariant('primary')}><Plus className="h-4 w-4" /> Registrar despesa</button>
            </EmptyState>
          ) : (
            <div className="space-y-2">
              {visible.map((e) => {
                const myShares = splits.filter((s) => s.expense_id === e.id)
                return (
                  <div key={e.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 transition hover:border-primary/30">
                    <Avatar src={memberAvatar(e.paid_by)} name={memberName(e.paid_by)} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-white">{e.description}</p>
                      <p className="truncate text-xs text-mut">
                        {e.category} • {fmtDateShort(e.paid_at)} • pago por {memberName(e.paid_by)} • {SPLIT_MODE_LABELS[e.split_mode]}
                        {e.outing_id ? ` • ${outings.find((o) => o.id === e.outing_id)?.name ?? ''}` : ''}
                        {e.trip_id ? ` • ${trips.find((t) => t.id === e.trip_id)?.name ?? ''}` : ''}
                      </p>
                      {myShares.length > 0 && (
                        <p className="truncate text-[11px] text-slate-500">
                          {myShares.map((s) => `${memberName(s.user_id)}: ${brl(s.share_cents)}`).join(' • ')}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold text-white">{brl(e.amount_cents)}</p>
                      {e.status === 'pending' ? (
                        <button onClick={() => void markPaid(e)} className="text-[11px] font-bold text-warning hover:underline" title="Marcar como paga">
                          pendente — pagar
                        </button>
                      ) : (
                        <p className="text-[11px] font-semibold text-success">paga ✓</p>
                      )}
                    </div>
                    <button onClick={() => openEdit(e)} className="rounded-lg p-2 text-mut transition hover:bg-white/10 hover:text-white" aria-label="Editar despesa">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => setDeleting(e)} className="rounded-lg p-2 text-mut transition hover:bg-danger/15 hover:text-red-300" aria-label="Excluir despesa">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          <p className="text-xs text-slate-500">
            Os valores são guardados em centavos inteiros no banco — nada de arredondamento surpresa. Não fazemos pagamentos bancários: o Together apenas calcula quem deve a quem.
          </p>
        </div>
      </div>

      {/* Modal despesa */}
      <Modal open={modalOpen && !!form} onClose={() => setModalOpen(false)} title={editing ? 'Editar despesa' : 'Nova despesa'} wide>
        {form && (
          <div className="space-y-4">
            <Field label="Descrição">
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ex.: Jantar no fondue" className={inputCls} autoFocus />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Valor (R$)">
                <input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0,00" className={inputCls} />
              </Field>
              <Field label="Categoria">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
                  {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Data">
                <input type="date" value={form.paidAt} onChange={(e) => setForm({ ...form, paidAt: e.target.value })} className={inputCls} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Quem pagou?">
                <select value={form.paidBy} onChange={(e) => setForm({ ...form, paidBy: e.target.value })} className={inputCls}>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.display_name}{m.id === user?.id ? ' (você)' : ''}</option>)}
                </select>
              </Field>
              <Field label="Status do pagamento">
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'paid' | 'pending' })} className={inputCls}>
                  <option value="paid">Paga</option>
                  <option value="pending">Pendente</option>
                </select>
              </Field>
            </div>

            <div>
              <span className={labelCls}>Como dividir?</span>
              <div className="grid gap-2 sm:grid-cols-3">
                {([
                  ['equal', 'Igualitária', 'Metade para cada um'],
                  ['payer', 'Quem pagou', 'Pago por um, dividido entre os dois'],
                  ['custom', 'Personalizada', 'Valores diferentes por pessoa'],
                ] as [SplitMode, string, string][]).map(([mode, label, desc]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setForm({ ...form, splitMode: mode })}
                    className={cn(
                      'rounded-2xl border px-3.5 py-3 text-left transition',
                      form.splitMode === mode ? 'border-primary bg-primary/10' : 'border-line bg-surface2 hover:border-slate-500'
                    )}
                  >
                    <span className="block text-sm font-bold text-white">{label}</span>
                    <span className="block text-xs text-mut">{desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {form.splitMode === 'custom' && (
              <div className="grid gap-3 sm:grid-cols-2">
                {members.map((m) => (
                  <Field key={m.id} label={`Parte de ${m.display_name.split(' ')[0]} (R$)`}>
                    <input
                      inputMode="decimal"
                      value={form.customShares[m.id] ?? ''}
                      onChange={(e) => setForm({ ...form, customShares: { ...form.customShares, [m.id]: e.target.value } })}
                      placeholder="0,00"
                      className={inputCls}
                    />
                  </Field>
                ))}
                <p className="text-xs text-mut sm:col-span-2">A soma das partes precisa ser exatamente o valor total.</p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Vincular a um passeio (opcional)">
                <select value={form.outingId} onChange={(e) => setForm({ ...form, outingId: e.target.value })} className={inputCls}>
                  <option value="">Nenhum</option>
                  {outings.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </Field>
              <Field label="Vincular a uma viagem (opcional)">
                <select value={form.tripId} onChange={(e) => setForm({ ...form, tripId: e.target.value })} className={inputCls}>
                  <option value="">Nenhuma</option>
                  {trips.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </Field>
            </div>

            <PhotoUpload value={form.receiptUrl} onChange={(u) => setForm({ ...form, receiptUrl: u })} label="Comprovante (opcional)" />

            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setModalOpen(false)} className={btnVariant('ghost')}>Cancelar</button>
              <button onClick={() => void save()} disabled={saving} className={btnVariant('primary')}>
                {saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Registrar despesa'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Excluir despesa"
        description={`“${deleting?.description}” (${deleting ? brl(deleting.amount_cents) : ''}) será removida e o acerto de contas será recalculado.`}
        confirmLabel="Excluir despesa"
        onCancel={() => setDeleting(null)}
        onConfirm={() => void doDelete()}
      />
    </div>
  )
}
