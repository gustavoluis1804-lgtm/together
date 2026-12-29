import type { EventItem } from './types'
import { parseISODate } from './format'

export const EVENT_CATEGORIES: { value: EventItem['category']; label: string; color: string }[] = [
  { value: 'viagem', label: 'Viagem', color: '#3985F5' },
  { value: 'passeio', label: 'Passeio', color: '#2DD4BF' },
  { value: 'encontro', label: 'Encontro', color: '#F59E0B' },
  { value: 'aniversario', label: 'Aniversário', color: '#EC4899' },
  { value: 'data_especial', label: 'Data especial', color: '#A78BFA' },
  { value: 'surpresa', label: 'Surpresa', color: '#8B5CF6' },
  { value: 'outro', label: 'Outro', color: '#94A3B8' },
]

export function categoryMeta(cat: EventItem['category']) {
  return EVENT_CATEGORIES.find((c) => c.value === cat) ?? EVENT_CATEGORIES[6]
}

export interface Occurrence {
  event: EventItem
  date: Date
  key: string
}

function addDays(d: Date, n: number): Date {
  const c = new Date(d)
  c.setDate(c.getDate() + n)
  return c
}

/** Expande eventos recorrentes dentro de [start, end] (inclusive). */
export function expandEvents(events: EventItem[], start: Date, end: Date): Occurrence[] {
  const out: Occurrence[] = []
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59)

  for (const ev of events) {
    if (ev.status === 'cancelled') continue
    const base = parseISODate(ev.starts_at)
    const until = ev.recurrence_until ? parseISODate(ev.recurrence_until) : null
    let cursor = new Date(base)
    let guard = 0
    while (cursor.getTime() <= endDay.getTime() && guard++ < 400) {
      if (until && cursor.getTime() > until.getTime()) break
      if (cursor.getTime() >= startDay.getTime()) {
        out.push({ event: ev, date: new Date(cursor), key: `${ev.id}-${cursor.toISOString()}` })
      }
      if (ev.recurrence === 'none') break
      if (ev.recurrence === 'weekly') cursor = addDays(cursor, 7)
      else if (ev.recurrence === 'monthly') {
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, cursor.getDate(), cursor.getHours(), cursor.getMinutes())
      } else if (ev.recurrence === 'yearly') {
        cursor = new Date(cursor.getFullYear() + 1, cursor.getMonth(), cursor.getDate(), cursor.getHours(), cursor.getMinutes())
      }
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime())
}

/** Próxima ocorrência (incluindo recorrentes) a partir de agora. */
export function nextEventOccurrence(events: EventItem[], now = new Date()): Occurrence | null {
  const horizon = addDays(now, 366 * 2)
  const occ = expandEvents(events, now, horizon)
  return occ[0] ?? null
}

/** Gera os dias do mês (segunda→domingo) para a grade do calendário. */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1)
  const lead = (first.getDay() + 6) % 7 // segunda = 0
  const days: Date[] = []
  for (let i = 0; i < 42; i++) days.push(addDays(first, i - lead))
  return days
}

export const WEEKDAY_LABELS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
export const MONTH_LABELS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
