import { useEffect, useMemo, useRef, useState } from 'react'
import { CloudSun, Droplets, Loader2, MapPin, Search, Wind } from 'lucide-react'
import { useTable } from '../contexts/AppContext'
import { Card, SectionTitle, weatherIcon } from '../components/ui'
import type { CityResult, DailyForecast } from '../lib/services'
import { fetchForecast, searchCities } from '../lib/services'
import { fmtDateShort } from '../lib/format'
import { cn } from '../lib/cn'

interface Place {
  label: string
  lat: number
  lng: number
  date?: string | null
}

export default function WeatherPage() {
  const { rows: trips } = useTable('trips')
  const { rows: outings } = useTable('outings')

  const [place, setPlace] = useState<Place>({ label: 'São Paulo, SP', lat: -23.5505, lng: -46.6333 })
  const [days, setDays] = useState<DailyForecast[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)

  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<CityResult[]>([])
  const [searching, setSearching] = useState(false)
  const [showSug, setShowSug] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  // Atalhos: destinos das próximas viagens/passeios com coordenadas.
  const shortcuts = useMemo(() => {
    const list: Place[] = []
    const withCoords = [
      ...trips.filter((t) => t.lat !== null && t.lng !== null).map((t) => ({ label: t.destination ?? t.name, lat: t.lat as number, lng: t.lng as number, date: t.starts_at })),
      ...outings.filter((o) => o.lat !== null && o.lng !== null).map((o) => ({ label: o.address ?? o.name, lat: o.lat as number, lng: o.lng as number, date: o.starts_at })),
    ]
    const seen = new Set<string>()
    for (const s of withCoords) {
      const key = `${s.lat.toFixed(2)}-${s.lng.toFixed(2)}`
      if (seen.has(key)) continue
      seen.add(key)
      list.push(s)
    }
    return list.slice(0, 6)
  }, [trips, outings])

  // Começa pelo próximo destino planejado, se houver.
  useEffect(() => {
    if (shortcuts.length > 0) setPlace((p) => (p.label === 'São Paulo, SP' ? shortcuts[0] : p))
  }, [shortcuts])

  useEffect(() => {
    let alive = true
    setLoading(true); setError(null)
    fetchForecast(place.lat, place.lng, 16)
      .then((d) => {
        if (!alive) return
        setDays(d)
        setUpdatedAt(new Date().toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }))
      })
      .catch(() => alive && setError('Não foi possível carregar a previsão. Verifique sua conexão e tente de novo.'))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [place])

  const onQuery = (v: string) => {
    setQuery(v)
    window.clearTimeout(timer.current)
    if (v.trim().length < 2) { setSuggestions([]); return }
    setSearching(true)
    timer.current = window.setTimeout(async () => {
      try {
        const r = await searchCities(v)
        setSuggestions(r)
        setShowSug(r.length > 0)
      } finally {
        setSearching(false)
      }
    }, 450)
  }

  const pick = (c: CityResult) => {
    const label = [c.name, c.admin1, c.country].filter(Boolean).join(' • ')
    setPlace({ label, lat: c.latitude, lng: c.longitude })
    setQuery('')
    setShowSug(false)
  }

  const targetDay = place.date ? days.find((d) => d.date === place.date?.slice(0, 10)) : undefined

  return (
    <div className="space-y-5">
      <SectionTitle title="Clima" subtitle="Previsão real (Open-Meteo) para os destinos de vocês — sem chave de API." />

      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-500" />
        <input
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onFocus={() => suggestions.length > 0 && setShowSug(true)}
          onBlur={() => window.setTimeout(() => setShowSug(false), 180)}
          placeholder="Buscar cidade ou destino… (ex.: Gramado)"
          className="w-full rounded-2xl border border-line bg-surface px-4 py-3 pl-11 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
        />
        {searching && <Loader2 className="absolute right-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 animate-spin text-primary" />}
        {showSug && suggestions.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-line bg-surface2 shadow-2xl shadow-black/60">
            {suggestions.map((c, i) => (
              <li key={i}>
                <button
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(c)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface3"
                >
                  <MapPin className="h-4 w-4 shrink-0 text-primary" />
                  <span className="text-sm font-medium text-white">
                    {c.name}
                    <span className="block text-xs text-mut">{[c.admin1, c.country].filter(Boolean).join(' • ')}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {shortcuts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {shortcuts.map((s, i) => (
            <button
              key={i}
              onClick={() => setPlace(s)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition',
                place.label === s.label ? 'bg-primary text-white ring-primary' : 'bg-surface text-mut ring-line hover:text-white'
              )}
            >
              <MapPin className="h-3.5 w-3.5" /> {s.label}
            </button>
          ))}
        </div>
      )}

      <Card className="relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/15 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <CloudSun className="h-4 w-4" /> Previsão para
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-white">{place.label}</h2>
            {updatedAt && <p className="text-xs text-slate-500">Atualizado em {updatedAt} (Open-Meteo)</p>}
          </div>
          {place.date && (
            <p className="rounded-full bg-surface2 px-3 py-1.5 text-xs font-semibold text-slate-300 ring-1 ring-line">
              Data planejada: {fmtDateShort(place.date)}
            </p>
          )}
        </div>

        {loading ? (
          <div className="skeleton mt-6 h-44 rounded-2xl" />
        ) : error ? (
          <p className="mt-6 rounded-2xl border border-danger/40 bg-danger/10 px-4 py-4 text-sm text-red-200">{error}</p>
        ) : (
          <>
            {targetDay ? (
              <div className="mt-5 flex flex-wrap items-center gap-5 rounded-2xl border border-primary/40 bg-primary/10 p-5">
                <span className="text-primary">{weatherIcon(targetDay.weatherCode, 'h-16 w-16')}</span>
                <div>
                  <p className="text-sm font-semibold text-sky-200">No dia do plano ({fmtDateShort(targetDay.date)})</p>
                  <p className="text-3xl font-extrabold text-white">
                    {targetDay.tempMax}° <span className="text-lg font-medium text-mut">{targetDay.tempMin}°</span>
                  </p>
                  <p className="text-sm text-slate-300">{targetDay.weatherLabel}</p>
                </div>
                <div className="ml-auto flex gap-4 text-sm text-slate-200">
                  <span className="inline-flex items-center gap-1.5"><Droplets className="h-4 w-4 text-sky-300" /> {targetDay.precipProb ?? '—'}%</span>
                  <span className="inline-flex items-center gap-1.5"><Wind className="h-4 w-4 text-sky-300" /> {targetDay.windMax} km/h</span>
                </div>
              </div>
            ) : place.date ? (
              <p className="mt-5 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-amber-100">
                A previsão para {fmtDateShort(place.date)} ainda não está disponível — o serviço meteorológico
                projeta até 16 dias. Volte mais perto da data. (Nunca tratamos estimativa distante como previsão garantida.)
              </p>
            ) : null}

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
              {days.slice(0, 8).map((d) => (
                <div key={d.date} className={cn('rounded-2xl border border-line bg-surface2/70 px-3 py-3.5 text-center', targetDay && d.date === targetDay.date && 'border-primary/60 bg-primary/10')}>
                  <p className="text-[11px] font-bold uppercase text-mut">{fmtDateShort(d.date)}</p>
                  <div className="my-2 flex justify-center text-primary">{weatherIcon(d.weatherCode)}</div>
                  <p className="font-bold text-white">{d.tempMax}° <span className="font-medium text-mut">{d.tempMin}°</span></p>
                  <p className="truncate text-[11px] text-slate-400">{d.weatherLabel}</p>
                  <p className="mt-1 flex items-center justify-center gap-1 text-[11px] text-sky-300">
                    <Droplets className="h-3 w-3" /> {d.precipProb ?? '—'}%
                  </p>
                  <p className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
                    <Wind className="h-3 w-3" /> {d.windMax} km/h
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Fonte: Open-Meteo (dados ao vivo). Probabilidade de chuva e demais valores são estimativas do modelo meteorológico.
            </p>
          </>
        )}
      </Card>
    </div>
  )
}
