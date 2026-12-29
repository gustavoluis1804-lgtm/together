// Formatação pt-BR: moeda (BRL a partir de centavos), datas e contagens regressivas.

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)

export function brl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** "1.234,56" → 123456 centavos. Aceita ponto ou vírgula como decimal. */
export function parseMoneyToCents(input: string): number {
  const cleaned = input.replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '')
  const normalized = cleaned.replace(',', '.')
  const value = parseFloat(normalized)
  if (Number.isNaN(value)) return 0
  return Math.round(value * 100)
}

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
const dateShort = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
const timeFmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = parseISODate(iso)
  return Number.isNaN(d.getTime()) ? '—' : dateFmt.format(d)
}

export function fmtDateShort(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = parseISODate(iso)
  return Number.isNaN(d.getTime()) ? '—' : dateShort.format(d)
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : timeFmt.format(d)
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return `${fmtDateShort(iso)} • ${fmtTime(iso)}`
}

/** Aceita ISO completo ou YYYY-MM-DD (interpreta como data local, sem deslocamento de fuso). */
export function parseISODate(iso: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  return new Date(iso)
}

export function toDateInputValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function toDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromDateTimeLocalValue(v: string): string | null {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

export interface CountdownParts {
  days: number
  hours: number
  minutes: number
  seconds: number
  isPast: boolean
}

export function countdownTo(targetISO: string, now: Date = new Date()): CountdownParts {
  const target = parseISODate(targetISO)
  const diff = target.getTime() - now.getTime()
  const abs = Math.abs(diff)
  return {
    days: Math.floor(abs / 86400000),
    hours: Math.floor(abs / 3600000) % 24,
    minutes: Math.floor(abs / 60000) % 60,
    seconds: Math.floor(abs / 1000) % 60,
    isPast: diff < 0,
  }
}

export function daysUntil(iso: string, now: Date = new Date()): number {
  const t = parseISODate(iso)
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.round((startOf(t) - startOf(now)) / 86400000)
}

/** Próxima ocorrência de uma data (anual ou única). */
export function nextOccurrence(dateISO: string, yearly: boolean, now: Date = new Date()): Date {
  const base = parseISODate(dateISO)
  if (!yearly) return base
  const thisYear = new Date(now.getFullYear(), base.getMonth(), base.getDate(), base.getHours(), base.getMinutes())
  if (thisYear.getTime() >= new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) return thisYear
  return new Date(now.getFullYear() + 1, base.getMonth(), base.getDate(), base.getHours(), base.getMinutes())
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

export function greeting(name: string): string {
  const h = new Date().getHours()
  const part = h < 6 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  const first = name.trim().split(/\s+/)[0]
  return `${part}, ${first}`
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'agora há pouco'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h}h`
  const d = Math.floor(h / 24)
  if (d < 30) return `há ${d} ${d === 1 ? 'dia' : 'dias'}`
  return fmtDateShort(iso)
}
