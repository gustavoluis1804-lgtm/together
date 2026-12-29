// ─────────────────────────────────────────────────────────────
// Together — motor financeiro.
// Todos os valores em CENTAVOS inteiros (nunca float de moeda).
// Três modelos de divisão:
//  1) igualitária   2) valores personalizados   3) quem pagou + cálculo automático
// ─────────────────────────────────────────────────────────────

import type { Expense, ExpenseSplit } from './types'

export interface Share {
  userId: string
  shareCents: number
}

/** Divide `total` igualmente; resto de centavos vai para os primeiros membros. */
export function splitEqual(totalCents: number, memberIds: string[]): Share[] {
  if (memberIds.length === 0) return []
  const base = Math.floor(totalCents / memberIds.length)
  const remainder = totalCents - base * memberIds.length
  return memberIds.map((userId, i) => ({
    userId,
    shareCents: base + (i < remainder ? 1 : 0),
  }))
}

/** Valores personalizados: a soma deve ser exatamente o total. */
export function splitCustom(totalCents: number, shares: Share[]): Share[] {
  const sum = shares.reduce((acc, s) => acc + s.shareCents, 0)
  const diff = totalCents - sum
  if (diff === 0 || shares.length === 0) return shares
  // Ajusta a diferença no primeiro item para fechar a conta.
  return shares.map((s, i) => (i === 0 ? { ...s, shareCents: s.shareCents + diff } : s))
}

/** Quem pagou paga a despesa; a divisão é igualitária e o saldo é calculado depois. */
export function splitByPayer(totalCents: number, memberIds: string[]): Share[] {
  return splitEqual(totalCents, memberIds)
}

export function computeShares(
  totalCents: number,
  mode: Expense['split_mode'],
  memberIds: string[],
  customShares?: Share[]
): Share[] {
  if (mode === 'custom' && customShares && customShares.length > 0) {
    return splitCustom(totalCents, customShares)
  }
  return splitEqual(totalCents, memberIds)
}

export interface Balance {
  userId: string
  paidCents: number
  owedCents: number
  /** positivo = pagou a mais (tem a receber); negativo = deve */
  netCents: number
}

/** Saldo líquido por integrante considerando despesas pagas e pendentes. */
export function computeBalances(
  expenses: Expense[],
  splits: ExpenseSplit[],
  memberIds: string[]
): Map<string, Balance> {
  const map = new Map<string, Balance>()
  for (const id of memberIds) map.set(id, { userId: id, paidCents: 0, owedCents: 0, netCents: 0 })

  const expenseById = new Map(expenses.map((e) => [e.id, e]))

  for (const e of expenses) {
    // Apenas despesas pagas entram no acerto de contas.
    if (e.status !== 'paid') continue
    const payer = map.get(e.paid_by)
    if (payer) payer.paidCents += e.amount_cents
    else map.set(e.paid_by, { userId: e.paid_by, paidCents: e.amount_cents, owedCents: 0, netCents: 0 })
  }

  for (const s of splits) {
    const exp = expenseById.get(s.expense_id)
    if (!exp || exp.status !== 'paid') continue
    const b = map.get(s.user_id)
    if (b) b.owedCents += s.share_cents
    else map.set(s.user_id, { userId: s.user_id, paidCents: 0, owedCents: s.share_cents, netCents: 0 })
  }

  for (const b of map.values()) b.netCents = b.paidCents - b.owedCents
  return map
}

export interface Settlement {
  fromUserId: string
  toUserId: string
  amountCents: number
}

/** Sugestão mínima de transferências para zerar os saldos. */
export function suggestSettlements(balances: Map<string, Balance>): Settlement[] {
  const debtors: Balance[] = []
  const creditors: Balance[] = []
  for (const b of balances.values()) {
    if (b.netCents < 0) debtors.push({ ...b })
    else if (b.netCents > 0) creditors.push({ ...b })
  }
  debtors.sort((a, b) => a.netCents - b.netCents)
  creditors.sort((a, b) => b.netCents - a.netCents)

  const result: Settlement[] = []
  let di = 0
  let ci = 0
  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di]
    const c = creditors[ci]
    const amount = Math.min(-d.netCents, c.netCents)
    if (amount > 0) result.push({ fromUserId: d.userId, toUserId: c.userId, amountCents: amount })
    d.netCents += amount
    c.netCents -= amount
    if (d.netCents === 0) di++
    if (c.netCents === 0) ci++
  }
  return result
}

export function totalByCategory(expenses: Expense[]): { category: string; cents: number }[] {
  const map = new Map<string, number>()
  for (const e of expenses) map.set(e.category, (map.get(e.category) ?? 0) + e.amount_cents)
  return [...map.entries()]
    .map(([category, cents]) => ({ category, cents }))
    .sort((a, b) => b.cents - a.cents)
}

export const EXPENSE_CATEGORIES = [
  'Hospedagem',
  'Alimentação',
  'Transporte',
  'Passeios e ingressos',
  'Compras',
  'Combustível',
  'Saúde',
  'Outros',
] as const
