import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun,
  ImagePlus, Loader2, MapPin, Search, Sun, X,
} from 'lucide-react'
import L from 'leaflet'
import { useApp } from '../contexts/AppContext'
import { fetchForecast, searchPlaces } from '../lib/services'
import type { DailyForecast, PlaceResult } from '../lib/services'
import { fmtDateShort, initials } from '../lib/format'
import { cn } from '../lib/cn'

// ───────────────────────── Estilos base ─────────────────────────

export const inputCls =
  'w-full rounded-[22px] border border-white/10 bg-white/[0.055] px-4 py-3 text-sm text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] placeholder:text-slate-500 outline-none transition focus:border-accent/70 focus:bg-white/[0.075] focus:ring-4 focus:ring-accent/15'

export const labelCls = 'mb-2 block text-[13px] font-semibold tracking-tight text-slate-300'

export function btnVariant(variant: 'primary' | 'ghost' | 'danger' | 'soft' = 'primary'): string {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold tracking-tight transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50'
  if (variant === 'primary')
    return `${base} bg-gradient-to-r from-accent to-accentsoft text-[#06101f] shadow-[0_14px_34px_rgba(169,199,255,0.28)] hover:shadow-[0_16px_40px_rgba(169,199,255,0.38)] hover:brightness-105`
  if (variant === 'danger') return `${base} bg-danger/15 text-red-200 ring-1 ring-danger/35 backdrop-blur hover:bg-danger/25`
  if (variant === 'ghost') return `${base} bg-white/[0.055] text-slate-100 ring-1 ring-white/10 backdrop-blur hover:bg-white/[0.1]`
  return `${base} bg-white/[0.07] text-slate-100 ring-1 ring-white/[0.08] backdrop-blur hover:bg-white/[0.12]`
}

/** Cápsula de vidro usada sobre fotos (duração, status, categoria…). */
export const glassPillCls =
  'glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-white'

/** Botão circular de vidro (coração, editar, setas…). */
export const circleBtnCls =
  'glass-pill flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/20 active:scale-95'

/** Chip de filtro no estilo da referência (ativo = azul-claro). */
export function chipCls(active: boolean): string {
  return cn(
    'shrink-0 rounded-full px-4 py-2 text-sm font-semibold ring-1 transition active:scale-[0.97]',
    active
      ? 'bg-gradient-to-r from-accent to-accentsoft text-[#06101f] ring-transparent shadow-[0_10px_26px_rgba(169,199,255,0.25)]'
      : 'bg-white/[0.055] text-slate-300 ring-white/10 backdrop-blur hover:bg-white/[0.1] hover:text-white'
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-3xl border border-white/[0.08] bg-surface/90 shadow-[0_24px_60px_rgba(0,0,0,0.38)] backdrop-blur', className)}>
      {children}
    </div>
  )
}

export function SectionTitle({
  title, subtitle, action,
}: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="truncate text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-white sm:text-[26px]">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function Avatar({ src, name, size = 40 }: { src?: string | null; name: string; size?: number }) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-full object-cover ring-2 ring-white/15"
      />
    )
  }
  return (
    <div
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accentsoft text-sm font-extrabold text-[#06101f] ring-2 ring-white/15"
    >
      {initials(name)}
    </div>
  )
}

export function EmptyState({
  icon, title, description, children,
}: { icon: ReactNode; title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-white/12 bg-white/[0.03] px-6 py-12 text-center backdrop-blur">
      <div className="glass-pill mb-4 flex h-16 w-16 items-center justify-center rounded-full text-accent">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-white">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-mut">{description}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  )
}

export function SkeletonGrid() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-44 rounded-3xl" />
      ))}
    </div>
  )
}

// ───────────────────────── Modal / Confirm ─────────────────────────

export function Modal({
  open, onClose, title, children, wide,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/80 p-0 backdrop-blur-md sm:items-center sm:p-6"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'max-h-[94vh] w-full overflow-y-auto rounded-t-[32px] border border-white/10 bg-[#0c0e12]/97 shadow-[0_30px_80px_rgba(0,0,0,0.6)] backdrop-blur-xl sm:rounded-[32px]',
              wide ? 'max-w-3xl' : 'max-w-xl'
            )}
          >
            <div className="sticky top-0 z-10 grid grid-cols-[40px_1fr_40px] items-center border-b border-white/[0.07] bg-[#0c0e12]/90 px-4 py-3.5 backdrop-blur-xl sm:px-5">
              <button
                onClick={onClose}
                className="glass-pill flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/20 active:scale-95"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
              <h3 className="truncate text-center text-base font-extrabold tracking-tight text-white">{title}</h3>
              <span />
            </div>
            <div className="p-5 sm:p-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function ConfirmDialog({
  open, title, description, confirmLabel = 'Confirmar', onCancel, onConfirm, busy,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  onCancel: () => void
  onConfirm: () => void
  busy?: boolean
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p className="text-sm leading-relaxed text-slate-300">{description}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button className={btnVariant('ghost')} onClick={onCancel} disabled={busy}>Voltar</button>
        <button className={btnVariant('danger')} onClick={onConfirm} disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

// ───────────────────────── Upload de foto ─────────────────────────

export function PhotoUpload({
  value, onChange, label = 'Foto',
}: { value: string | null; onChange: (url: string | null) => void; label?: string }) {
  const { db, toast } = useApp()
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handle = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const url = await db.uploadPhoto(file)
      onChange(url)
      toast('Foto enviada com sucesso.')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no upload.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <span className={labelCls}>{label}</span>
      <div
        className={cn(
          'group relative flex h-44 cursor-pointer items-center justify-center overflow-hidden rounded-[28px] border border-dashed border-white/15 bg-white/[0.04] transition hover:border-accent/60 hover:bg-white/[0.07]',
          value && 'border-solid border-white/10'
        )}
        onClick={() => inputRef.current?.click()}
      >
        {value ? (
          <>
            <img src={value} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-hover:opacity-100">
              <span className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-white">
                <ImagePlus className="h-5 w-5" /> Trocar foto
              </span>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 text-slate-400">
            {busy ? <Loader2 className="h-8 w-8 animate-spin text-accent" /> : <ImagePlus className="h-8 w-8" />}
            <span className="text-sm font-semibold">{busy ? 'Enviando…' : 'Toque para enviar uma foto'}</span>
            <span className="text-xs text-slate-500">JPG, PNG ou WebP • até 8 MB</span>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handle(e.target.files?.[0])}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="mt-2 text-xs font-semibold text-red-300 hover:text-red-200"
        >
          Remover foto
        </button>
      )}
    </div>
  )
}

// ───────────────────────── Busca de lugares (Nominatim) ─────────────────────────

export function PlaceSearchInput({
  value, onChange, onSelect, placeholder = 'Buscar endereço ou lugar…',
}: {
  value: string
  onChange: (v: string) => void
  onSelect: (p: PlaceResult) => void
  placeholder?: string
}) {
  const [text, setText] = useState(value)
  const [results, setResults] = useState<PlaceResult[]>([])
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => setText(value), [value])

  const handleChange = (v: string) => {
    setText(v)
    onChange(v)
    window.clearTimeout(timer.current)
    if (v.trim().length < 3) { setResults([]); return }
    setSearching(true)
    timer.current = window.setTimeout(async () => {
      try {
        const r = await searchPlaces(v)
        setResults(r)
        setOpen(r.length > 0)
      } finally {
        setSearching(false)
      }
    }, 500)
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      <input
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 180)}
        placeholder={placeholder}
        className={cn(inputCls, 'pl-10')}
      />
      {searching && <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-primary" />}
      {open && results.length > 0 && (
        <ul className="glass absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-[24px] border border-white/10 bg-[#14171d]/95 shadow-2xl shadow-black/70">
          {results.map((r, i) => (
            <li key={i}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(r.address); onSelect(r); setOpen(false) }}
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-white/[0.07]"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>
                  <span className="block text-sm font-medium text-white">{r.name}</span>
                  <span className="block text-xs text-mut">{r.address}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ───────────────────────── Mapa (Leaflet / OpenStreetMap) ─────────────────────────

export interface MapMarker {
  lat: number
  lng: number
  label?: string
  color?: string
}

export function MapView({
  markers, center, zoom = 13, height = 300, onMapClick, className,
}: {
  markers: MapMarker[]
  center?: { lat: number; lng: number }
  zoom?: number
  height?: number
  onMapClick?: (lat: number, lng: number) => void
  className?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const clickRef = useRef(onMapClick)
  clickRef.current = onMapClick

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    const c = center ?? markers[0] ?? { lat: -23.55, lng: -46.63 }
    const map = L.map(containerRef.current, { scrollWheelZoom: false }).setView([c.lat, c.lng], zoom)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 20,
    }).addTo(map)
    map.on('click', (e: L.LeafletMouseEvent) => clickRef.current?.(e.latlng.lat, e.latlng.lng))
    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const layer = layerRef.current
    const map = mapRef.current
    if (!layer || !map) return
    layer.clearLayers()
    for (const m of markers) {
      const icon = L.divIcon({
        className: 'together-marker',
        html: `<div style="width:26px;height:26px;border-radius:999px;background:${m.color ?? '#A9C7FF'};border:3px solid #fff;box-shadow:0 6px 18px rgba(0,0,0,.55)"></div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      })
      const marker = L.marker([m.lat, m.lng], { icon }).addTo(layer)
      if (m.label) marker.bindPopup(`<strong>${m.label}</strong>`)
    }
    if (markers.length > 0 && center) map.panTo([center.lat, center.lng])
  }, [markers, center?.lat, center?.lng])

  return <div ref={containerRef} style={{ height }} className={cn('z-0 w-full overflow-hidden rounded-[28px] ring-1 ring-white/10', className)} />
}

// ───────────────────────── Clima ─────────────────────────

export function weatherIcon(code: number, cls = 'h-6 w-6') {
  if (code === 0) return <Sun className={cls} />
  if (code <= 2) return <CloudSun className={cls} />
  if (code === 45 || code === 48) return <CloudFog className={cls} />
  if ((code >= 51 && code <= 57) || (code >= 80 && code <= 82)) return <CloudDrizzle className={cls} />
  if (code >= 71 && code <= 77) return <CloudSnow className={cls} />
  if (code >= 95) return <CloudLightning className={cls} />
  if (code >= 61) return <CloudRain className={cls} />
  return <Cloud className={cls} />
}

export function WeatherCard({
  lat, lng, targetDate, compact,
}: { lat: number | null; lng: number | null; targetDate?: string | null; compact?: boolean }) {
  const [days, setDays] = useState<DailyForecast[]>([])
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    if (lat === null || lng === null) return
    fetchForecast(lat, lng, 16)
      .then((d) => { if (alive) { setDays(d); setUpdatedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })) } })
      .catch(() => alive && setError('Previsão indisponível no momento.'))
    return () => { alive = false }
  }, [lat, lng])

  if (lat === null || lng === null) {
    return (
      <div className="rounded-[24px] border border-dashed border-white/12 bg-white/[0.035] px-4 py-5 text-sm text-slate-400">
        Adicione a localização deste item para ver a previsão do tempo da data planejada.
      </div>
    )
  }
  if (error) {
    return <div className="rounded-[24px] border border-white/10 bg-white/[0.035] px-4 py-5 text-sm text-slate-400">{error}</div>
  }
  if (days.length === 0) {
    return <div className="skeleton h-36 rounded-[24px]" />
  }

  const targetKey = targetDate ? targetDate.slice(0, 10) : null
  const target = targetKey ? days.find((d) => d.date === targetKey) : undefined
  const shown = target ? [target, ...days.filter((d) => d.date !== targetKey).slice(0, 3)] : days.slice(0, compact ? 4 : 7)

  return (
    <div className="rounded-[28px] border border-white/[0.08] bg-white/[0.035] p-4 backdrop-blur sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="glass-pill rounded-full px-3 py-1.5 text-[11px] font-bold text-white">
          Clima {target ? `— ${fmtDateShort(target.date)}` : '— próximos dias'}
        </p>
        {updatedAt && <p className="text-[11px] text-slate-500">Atualizado às {updatedAt}</p>}
      </div>
      {targetDate && !target && (
        <p className="mb-3 rounded-2xl bg-warning/10 px-3.5 py-2.5 text-xs font-medium text-amber-200">
          A previsão para {fmtDateShort(targetDate)} ainda não está disponível (limite do serviço meteorológico).
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {shown.map((d) => (
          <div
            key={d.date}
            className={cn(
              'rounded-[20px] border border-white/[0.07] bg-black/30 px-3 py-3 text-center backdrop-blur',
              target && d.date === target.date && 'border-accent/60 bg-accent/10'
            )}
          >
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{fmtDateShort(d.date)}</p>
            <div className="my-1.5 flex justify-center text-accent">{weatherIcon(d.weatherCode)}</div>
            <p className="text-sm font-bold text-white">{d.tempMax}° <span className="font-medium text-mut">{d.tempMin}°</span></p>
            <p className="truncate text-[11px] text-slate-400">{d.weatherLabel}</p>
            {d.precipProb !== null && <p className="text-[11px] text-sky-300">💧 {d.precipProb}%</p>}
          </div>
        ))}
      </div>
      {target && (
        <p className="mt-2 text-xs text-mut">
          No dia planejado: vento máx. de {target.windMax} km/h
          {target.precipProb !== null ? ` e ${target.precipProb}% de probabilidade de chuva` : ''}.
        </p>
      )}
    </div>
  )
}
