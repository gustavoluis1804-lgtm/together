import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Footprints, Gift, MapPin,
  Plane, Plus, Search, SlidersHorizontal, Sparkles, TrendingUp, Wallet, X,
} from 'lucide-react'
import { useApp, useNow, useTable } from '../contexts/AppContext'
import { Avatar, Card, EmptyState, btnVariant, chipCls, circleBtnCls, glassPillCls } from '../components/ui'
import { Logo } from '../components/Layout'
import { brl, countdownTo, daysUntil, fmtDateShort, greeting, nextOccurrence, timeAgo } from '../lib/format'
import { categoryMeta, expandEvents, monthGrid, nextEventOccurrence, WEEKDAY_LABELS, MONTH_LABELS } from '../lib/calendar'
import { computeBalances } from '../lib/finance'
import { cn } from '../lib/cn'

function CountdownBoxes({ targetISO }: { targetISO: string }) {
  const now = useNow(1000)
  const c = countdownTo(targetISO, now)
  const cells = [
    { v: c.days, label: c.days === 1 ? 'dia' : 'dias' },
    { v: c.hours, label: 'horas' },
    { v: c.minutes, label: 'min' },
    { v: c.seconds, label: 'seg' },
  ]
  return (
    <div className="flex flex-wrap gap-2">
      {cells.map((cell) => (
        <div key={cell.label} className="glass-pill min-w-[62px] flex-1 rounded-[20px] px-2 py-2.5 text-center sm:flex-none">
          <p className="text-xl font-extrabold tabular-nums tracking-tight text-white">{String(cell.v).padStart(2, '0')}</p>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300">{cell.label}</p>
        </div>
      ))}
      {c.isPast && <p className="self-center text-xs font-semibold text-warning">acontecendo agora</p>}
    </div>
  )
}

function tripDurationLabel(trip: { starts_at: string | null; ends_at: string | null }): string {
  if (trip.starts_at && trip.ends_at) {
    const days = Math.max(1, daysUntil(trip.ends_at) - daysUntil(trip.starts_at) + 1)
    const nights = Math.max(0, days - 1)
    return `${days} ${days === 1 ? 'dia' : 'dias'} • ${nights} ${nights === 1 ? 'noite' : 'noites'}`
  }
  if (trip.starts_at) {
    const d = daysUntil(trip.starts_at)
    if (d > 0) return `faltam ${d} dias`
    if (d === 0) return 'começa hoje'
  }
  return 'datas a definir'
}

export default function DashboardPage() {
  const { user, partner, couple, members } = useApp()
  const navigate = useNavigate()
  const now = useNow(60000)

  const { rows: events } = useTable('events')
  const { rows: trips } = useTable('trips')
  const { rows: outings } = useTable('outings')
  const { rows: expenses } = useTable('expenses')
  const { rows: splits } = useTable('expense_splits')
  const { rows: specialDates } = useTable('special_dates')
  const { rows: surprises } = useTable('surprises')
  const { rows: places } = useTable('saved_places')
  const { rows: notifications } = useTable('notifications', user ? { user_id: user.id } : undefined)

  const [heroIndex, setHeroIndex] = useState(0)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)

  const nextEvent = useMemo(() => nextEventOccurrence(events, new Date()), [events])

  const specialNext = useMemo(() => {
    const candidates = specialDates.map((s) => ({
      name: s.name,
      date: nextOccurrence(s.date, s.yearly),
    })).sort((a, b) => a.date.getTime() - b.date.getTime())
    return candidates[0] ?? null
  }, [specialDates])

  const countdownTarget = useMemo(() => {
    const evTime = nextEvent ? nextEvent.date.getTime() : Infinity
    const spTime = specialNext ? specialNext.date.getTime() : Infinity
    if (evTime === Infinity && spTime === Infinity) return null
    return evTime <= spTime
      ? { iso: nextEvent!.date.toISOString(), title: nextEvent!.event.title, label: 'Próximo evento' }
      : { iso: specialNext!.date.toISOString(), title: specialNext!.name, label: 'Próxima data especial' }
  }, [nextEvent, specialNext])

  const heroTrips = useMemo(
    () =>
      trips
        .filter((t) => t.status !== 'done' && t.status !== 'cancelled')
        .sort((a, b) => String(a.starts_at ?? '9999').localeCompare(String(b.starts_at ?? '9999'))),
    [trips]
  )

  const safeHeroIndex = heroTrips.length ? Math.min(heroIndex, heroTrips.length - 1) : 0
  const heroTrip = heroTrips[safeHeroIndex] ?? null
  const heroPrev = () => setHeroIndex((i) => (heroTrips.length ? (i - 1 + heroTrips.length) % heroTrips.length : 0))
  const heroNext = () => setHeroIndex((i) => (heroTrips.length ? (i + 1) % heroTrips.length : 0))

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q.length < 2) return []
    const results: { kind: string; icon: typeof Plane; title: string; sub: string; href: string }[] = []
    for (const t of trips) {
      if (`${t.name} ${t.destination ?? ''}`.toLowerCase().includes(q)) {
        results.push({ kind: 'Viagem', icon: Plane, title: t.name, sub: t.destination ?? 'Destino a definir', href: `/viagens/${t.id}` })
      }
    }
    for (const o of outings) {
      if (`${o.name} ${o.address ?? ''}`.toLowerCase().includes(q)) {
        results.push({ kind: 'Passeio', icon: Footprints, title: o.name, sub: o.address ?? 'Local a definir', href: `/passeios/${o.id}` })
      }
    }
    for (const p of places) {
      if (`${p.name} ${p.address ?? ''} ${p.category}`.toLowerCase().includes(q)) {
        results.push({ kind: 'Destino salvo', icon: MapPin, title: p.name, sub: p.address ?? p.category, href: '/destinos' })
      }
    }
    for (const e of events) {
      if (`${e.title} ${e.location ?? ''}`.toLowerCase().includes(q)) {
        results.push({ kind: 'Evento', icon: CalendarDays, title: e.title, sub: fmtDateShort(e.starts_at), href: '/calendario' })
      }
    }
    return results.slice(0, 6)
  }, [query, trips, outings, places, events])

  const upcomingOutings = useMemo(
    () =>
      outings
        .filter((o) => o.status !== 'done' && o.status !== 'cancelled' && o.starts_at && new Date(o.starts_at) >= new Date())
        .sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)))
        .slice(0, 4),
    [outings]
  )

  const finances = useMemo(() => {
    const totalPaid = expenses.filter((e) => e.status === 'paid').reduce((a, e) => a + e.amount_cents, 0)
    const plannedBudget =
      outings.filter((o) => o.status === 'planned').reduce((a, o) => a + o.budget_cents, 0) +
      trips.filter((t) => t.status === 'planned').reduce((a, t) => a + t.budget_cents, 0)
    const memberIds = members.map((m) => m.id)
    const balances = memberIds.length ? computeBalances(expenses, splits, memberIds) : new Map()
    const myNet = user ? (balances.get(user.id)?.netCents ?? 0) : 0
    return { totalPaid, plannedBudget, myNet, pendingCount: expenses.filter((e) => e.status === 'pending').length }
  }, [expenses, splits, outings, trips, members, user])

  const monthDays = useMemo(() => monthGrid(now.getFullYear(), now.getMonth()), [now])
  const monthOccurrences = useMemo(
    () => expandEvents(events, monthDays[0], monthDays[41]),
    [events, monthDays]
  )
  const occByDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const o of monthOccurrences) {
      const k = `${o.date.getFullYear()}-${o.date.getMonth()}-${o.date.getDate()}`
      map.set(k, (map.get(k) ?? 0) + 1)
    }
    return map
  }, [monthOccurrences])

  const recentNotifs = [...notifications].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)
  const hasActiveSurprise = surprises.some((s) => new Date(s.reveal_at).getTime() > Date.now())

  return (
    <div className="space-y-6">
      {/* Saudação + busca em cápsula (referência) */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-white sm:text-[32px]">
              {greeting(user?.display_name ?? 'oi')}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-400">
              <span>{couple?.name ?? 'Nosso espaço'}</span>
              {partner && (
                <>
                  <span className="flex -space-x-1.5">
                    <Avatar src={user?.avatar_url} name={user?.display_name ?? ''} size={20} />
                    <Avatar src={partner.avatar_url} name={partner.display_name} size={20} />
                  </span>
                  <span>juntos, planejando o próximo capítulo</span>
                </>
              )}
            </p>
          </div>
          <div className="hidden gap-2 sm:flex">
            <Link to="/calendario?novo=1" className={btnVariant('ghost')}><CalendarDays className="h-4 w-4" /> Evento</Link>
            <Link to="/passeios?novo=1" className={btnVariant('primary')}><Plus className="h-4 w-4" /> Novo passeio</Link>
          </div>
        </div>

        <div className="relative mt-5 max-w-2xl">
          <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] p-1.5 pl-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur transition focus-within:border-accent/60 focus-within:ring-4 focus-within:ring-accent/15">
            <Search className="h-5 w-5 shrink-0 text-accent" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => { setSearchOpen(true); setQuickOpen(false) }}
              onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
              placeholder="Buscar viagens, passeios e destinos…"
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-500"
              aria-label="Buscar no Together"
            />
            {query && (
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setQuery('')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/10 hover:text-white"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { setQuickOpen((v) => !v); setSearchOpen(false) }}
              className={cn(circleBtnCls, 'h-11 w-11 shrink-0', quickOpen && 'bg-accent text-[#06101f] hover:bg-accent')}
              aria-label="Atalhos rápidos"
              title="Atalhos rápidos"
            >
              <SlidersHorizontal className="h-5 w-5" />
            </button>
          </div>

          {searchOpen && query.trim().length >= 2 && (
            <div className="glass absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-[24px] border border-white/10 bg-[#14171d]/95 shadow-2xl shadow-black/70">
              {searchResults.length === 0 ? (
                <p className="px-4 py-3.5 text-sm text-slate-400">Nada encontrado para “{query.trim()}”.</p>
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {searchResults.map((r, i) => (
                    <li key={`${r.href}-${i}`}>
                      <button
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { navigate(r.href); setQuery(''); setSearchOpen(false) }}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/[0.07]"
                      >
                        <span className="glass-pill flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-accent">
                          <r.icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-white">{r.title}</span>
                          <span className="block truncate text-xs text-slate-400">{r.kind} • {r.sub}</span>
                        </span>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {quickOpen && (
            <div className="glass absolute inset-x-0 top-full z-40 mt-2 flex flex-wrap gap-2 rounded-[24px] border border-white/10 bg-[#14171d]/95 p-3 shadow-2xl shadow-black/70">
              <Link to="/viagens" onClick={() => setQuickOpen(false)} className={chipCls(true)}>Viagens</Link>
              <Link to="/passeios" onClick={() => setQuickOpen(false)} className={chipCls(false)}>Passeios</Link>
              <Link to="/destinos" onClick={() => setQuickOpen(false)} className={chipCls(false)}>Destinos</Link>
              <Link to="/financas" onClick={() => setQuickOpen(false)} className={chipCls(false)}>Finanças</Link>
              <Link to="/clima" onClick={() => setQuickOpen(false)} className={chipCls(false)}>Clima</Link>
              <Link to="/memorias" onClick={() => setQuickOpen(false)} className={chipCls(false)}>Memórias</Link>
            </div>
          )}
        </div>

        <div className="mt-3 flex gap-2 sm:hidden">
          <Link to="/calendario?novo=1" className={cn(btnVariant('ghost'), 'flex-1')}><CalendarDays className="h-4 w-4" /> Evento</Link>
          <Link to="/passeios?novo=1" className={cn(btnVariant('primary'), 'flex-1')}><Plus className="h-4 w-4" /> Novo passeio</Link>
        </div>
      </motion.div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">Escolha sua próxima viagem</h2>
          <p className="mt-0.5 text-sm text-slate-400">Naveguem pelas escapadas que vocês já planejaram.</p>
        </div>
        <Link to="/viagens" className={cn(glassPillCls, 'hidden shrink-0 px-3.5 py-2 text-xs sm:inline-flex')}>
          Ver todas <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Próxima viagem — hero carrossel (referência) */}
        <motion.div
          initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
          className="relative overflow-hidden rounded-[32px] border border-white/10 shadow-[0_30px_80px_rgba(0,0,0,0.5)] xl:col-span-2"
        >
          {heroTrip ? (
            <>
              <img
                key={heroTrip.id}
                src={heroTrip.cover_url ?? 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=1800&auto=format&fit=crop'}
                alt=""
                className="h-[400px] w-full object-cover sm:h-[440px]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/28 to-black/10" />
              <span className={cn(glassPillCls, 'absolute left-4 top-4 sm:left-5 sm:top-5')}>
                <Plane className="h-3.5 w-3.5 text-accent" /> {tripDurationLabel(heroTrip)}
              </span>
              <Link
                to={`/viagens/${heroTrip.id}`}
                aria-label={`Abrir viagem ${heroTrip.name}`}
                className={cn(circleBtnCls, 'absolute right-4 top-4 sm:right-5 sm:top-5')}
              >
                <ArrowUpRight className="h-5 w-5" />
              </Link>
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-200">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <MapPin className="h-4 w-4 text-accent" /> {heroTrip.destination ?? 'Destino a definir'}
                  </span>
                  {heroTrip.starts_at && (
                    <span className="text-slate-300">
                      {fmtDateShort(heroTrip.starts_at)}{heroTrip.ends_at ? ` → ${fmtDateShort(heroTrip.ends_at)}` : ''}
                    </span>
                  )}
                </p>
                <h2 className="mt-1 line-clamp-2 text-[26px] font-extrabold leading-tight tracking-tight text-white sm:text-3xl">{heroTrip.name}</h2>

                <div className="mt-4 flex items-center justify-between gap-2 rounded-full border border-white/12 bg-black/45 p-1.5 shadow-lg backdrop-blur-xl">
                  <button
                    onClick={heroPrev}
                    disabled={heroTrips.length <= 1}
                    aria-label="Viagem anterior"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/10 transition hover:bg-white/20 active:scale-95 disabled:opacity-35"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <Link to={`/viagens/${heroTrip.id}`} className="min-w-0 flex-1 px-1 text-center">
                    <span className="block truncate text-base font-extrabold tracking-tight text-white">
                      {heroTrip.budget_cents > 0 ? brl(heroTrip.budget_cents) : 'Orçamento a definir'}
                    </span>
                    <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">orçamento da viagem</span>
                  </Link>
                  <button
                    onClick={heroNext}
                    disabled={heroTrips.length <= 1}
                    aria-label="Próxima viagem"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accentsoft text-[#06101f] shadow-[0_10px_26px_rgba(169,199,255,0.35)] transition hover:brightness-105 active:scale-95 disabled:opacity-35"
                  >
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>

                {heroTrips.length > 1 && (
                  <div className="mt-3 flex justify-center gap-1.5">
                    {heroTrips.map((t, i) => (
                      <button
                        key={t.id}
                        onClick={() => setHeroIndex(i)}
                        aria-label={`Ver viagem ${i + 1}: ${t.name}`}
                        className={cn(
                          'h-1.5 rounded-full transition-all',
                          i === safeHeroIndex ? 'w-7 bg-accent' : 'w-1.5 bg-white/35 hover:bg-white/60'
                        )}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex h-[400px] flex-col items-center justify-center bg-surface px-6 text-center sm:h-[440px]">
              <span className="glass-pill mb-4 flex h-16 w-16 items-center justify-center rounded-full text-accent">
                <Plane className="h-7 w-7" />
              </span>
              <h2 className="text-lg font-extrabold text-white">Nenhuma viagem planejada ainda</h2>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-400">Planejem a próxima escapada: destino, datas, orçamento e roteiro em um só lugar.</p>
              <Link to="/viagens?novo=1" className={cn(btnVariant('primary'), 'mt-5')}><Plus className="h-4 w-4" /> Planejar viagem</Link>
            </div>
          )}
        </motion.div>

        {/* Contagem regressiva */}
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="relative h-full overflow-hidden p-5">
            <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-accent/15 blur-3xl" />
            <p className={cn(glassPillCls, 'px-3 py-1.5')}>
              <Sparkles className="h-3.5 w-3.5 text-accent" /> Contagem regressiva
            </p>
            {countdownTarget ? (
              <>
                <h3 className="mt-2 line-clamp-2 text-lg font-bold leading-snug text-white">{countdownTarget.title}</h3>
                <p className="text-sm text-mut">{countdownTarget.label} • {fmtDateShort(countdownTarget.iso)}</p>
                <div className="mt-4">
                  <CountdownBoxes targetISO={countdownTarget.iso} />
                </div>
                <Link to="/calendario" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-accent hover:underline">
                  Ver no calendário <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            ) : (
              <>
                <h3 className="mt-2 text-lg font-bold text-white">Nada no horizonte… ainda</h3>
                <p className="mt-1 text-sm leading-relaxed text-mut">Crie um evento ou cadastre uma data especial para começar a contagem.</p>
                <Link to="/datas-especiais" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                  <Gift className="h-4 w-4" /> Cadastrar data especial
                </Link>
              </>
            )}

            {hasActiveSurprise && (
              <div className="mt-5 rounded-2xl border border-violet-400/30 bg-violet-500/10 p-3.5">
                <p className="flex items-center gap-2 text-sm font-bold text-violet-200">
                  <Sparkles className="h-4 w-4" /> Uma surpresa está a caminho
                </p>
                <Link to="/surpresas" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-violet-300 hover:underline">
                  Ver detalhes visíveis <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </Card>
        </motion.div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Mini calendário */}
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold text-white">{MONTH_LABELS[now.getMonth()]}</h3>
            <Link to="/calendario" className="text-xs font-semibold text-primary hover:underline">Abrir calendário</Link>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_LABELS.map((d) => (
              <p key={d} className="pb-1 text-[10px] font-bold uppercase text-mut">{d}</p>
            ))}
            {monthDays.map((day) => {
              const inMonth = day.getMonth() === now.getMonth()
              const isToday =
                day.getDate() === now.getDate() && day.getMonth() === now.getMonth() && day.getFullYear() === now.getFullYear()
              const count = occByDay.get(`${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`) ?? 0
              return (
                <button
                  key={day.toISOString()}
                  onClick={() => navigate('/calendario')}
                  className={cn(
                    'relative flex aspect-square flex-col items-center justify-center rounded-full text-sm transition hover:bg-white/10 active:scale-95',
                    inMonth ? 'text-slate-200' : 'text-slate-600',
                    isToday && 'bg-gradient-to-br from-accent to-accentsoft font-extrabold text-[#06101f] shadow-[0_10px_26px_rgba(169,199,255,0.35)] hover:bg-accent'
                  )}
                >
                  {day.getDate()}
                  {count > 0 && (
                    <span className="mt-0.5 flex gap-0.5">
                      {Array.from({ length: Math.min(count, 3) }).map((_, i) => (
                        <span key={i} className={cn('h-1 w-1 rounded-full', isToday ? 'bg-[#06101f]' : 'bg-accent')} />
                      ))}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          {nextEvent && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-surface2 px-3.5 py-3">
              <span className="h-9 w-1.5 rounded-full" style={{ background: categoryMeta(nextEvent.event.category).color }} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{nextEvent.event.title}</p>
                <p className="text-xs text-mut">{fmtDateShort(nextEvent.date.toISOString())} • {categoryMeta(nextEvent.event.category).label}</p>
              </div>
            </div>
          )}
        </Card>

        {/* Resumo financeiro */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-bold text-white"><Wallet className="h-4.5 w-4.5 text-primary" /> Finanças do casal</h3>
            <Link to="/financas" className="text-xs font-semibold text-primary hover:underline">Detalhes</Link>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-mut">Total já gasto</span>
              <span className="font-bold text-white">{brl(finances.totalPaid)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-mut">Orçamento planejado</span>
              <span className="font-semibold text-slate-200">{brl(finances.plannedBudget)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-3">
              <span className="text-mut">Seu saldo no acerto</span>
              <span className={cn('inline-flex items-center gap-1 font-bold', finances.myNet > 0 ? 'text-success' : finances.myNet < 0 ? 'text-warning' : 'text-slate-300')}>
                <TrendingUp className="h-4 w-4" />
                {finances.myNet === 0 ? 'Tudo certo' : `${finances.myNet > 0 ? '+ ' : '− '}${brl(Math.abs(finances.myNet))}`}
              </span>
            </div>
            {finances.pendingCount > 0 && (
              <p className="rounded-xl bg-warning/10 px-3 py-2 text-xs font-medium text-amber-200">
                {finances.pendingCount} {finances.pendingCount === 1 ? 'despesa pendente' : 'despesas pendentes'} aguardando pagamento.
              </p>
            )}
            <Link to="/financas?novo=1" className={cn(btnVariant('soft'), 'w-full')}><Plus className="h-4 w-4" /> Registrar despesa</Link>
          </div>
        </Card>

        {/* Atividade recente */}
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold text-white">Atividade recente</h3>
            <Link to="/notificacoes" className="text-xs font-semibold text-primary hover:underline">Ver tudo</Link>
          </div>
          {recentNotifs.length === 0 ? (
            <p className="py-6 text-center text-sm text-mut">Nenhuma atividade por aqui ainda. Quando um de vocês criar algo, aparece aqui.</p>
          ) : (
            <ul className="space-y-3">
              {recentNotifs.map((n) => (
                <li key={n.id} className="flex gap-3">
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.is_read ? 'bg-slate-600' : 'bg-primary')} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{n.title}</p>
                    {n.body && <p className="truncate text-xs text-mut">{n.body}</p>}
                    <p className="text-[11px] text-slate-500">{timeAgo(n.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Próximos passeios */}
      <div>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-white"><Footprints className="h-5 w-5 text-primary" /> Próximos passeios</h2>
            <p className="text-sm text-mut">O que vem a seguir na agenda de vocês dois.</p>
          </div>
          <Link to="/passeios" className="text-sm font-semibold text-primary hover:underline">Ver todos</Link>
        </div>
        {upcomingOutings.length === 0 ? (
          <EmptyState
            icon={<Footprints className="h-7 w-7" />}
            title="Nenhum passeio marcado"
            description="Crie o primeiro passeio: data, lugar, orçamento, atividades e checklist — tudo junto."
          >
            <Link to="/passeios?novo=1" className={btnVariant('primary')}><Plus className="h-4 w-4" /> Criar passeio</Link>
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {upcomingOutings.map((o, i) => (
              <motion.button
                key={o.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                onClick={() => navigate(`/passeios/${o.id}`)}
                className="group relative overflow-hidden rounded-[30px] border border-white/10 text-left shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
              >
                <img src={o.cover_url ?? 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=1200&auto=format&fit=crop'} alt="" className="h-56 w-full object-cover transition duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/25 to-transparent" />
                <span className={cn(glassPillCls, 'absolute left-3.5 top-3.5')}>
                  {o.starts_at ? fmtDateShort(o.starts_at) : 'Sem data'}
                </span>
                <span className={cn(circleBtnCls, 'absolute right-3.5 top-3.5 h-9 w-9')}>
                  <ArrowUpRight className="h-4.5 w-4.5" />
                </span>
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                    faltam {o.starts_at ? daysUntil(o.starts_at) : '—'}d
                  </p>
                  <h3 className="mt-1 line-clamp-1 text-base font-extrabold tracking-tight text-white">{o.name}</h3>
                  <p className="line-clamp-1 text-xs text-slate-300">{o.address ?? 'Local a definir'}</p>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </div>

      <p className="hidden items-center gap-2 text-center text-xs text-slate-600 lg:flex">
        <Logo compact /> Together — feito para dois.
      </p>
    </div>
  )
}
