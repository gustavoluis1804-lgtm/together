// ─────────────────────────────────────────────────────────────
// Integrações externas REAIS e gratuitas (sem chave de API exposta):
//  • Open-Meteo Forecast API  — previsão do tempo
//  • Open-Meteo Geocoding     — busca de cidades por nome
//  • Nominatim (OpenStreetMap)— busca de endereços/lugares
// Os dados são buscados ao vivo; nenhum valor é inventado.
// ─────────────────────────────────────────────────────────────

export interface DailyForecast {
  date: string // YYYY-MM-DD
  tempMax: number
  tempMin: number
  weatherCode: number
  weatherLabel: string
  precipProb: number | null
  windMax: number
}

export interface CityResult {
  name: string
  country: string | null
  admin1: string | null
  latitude: number
  longitude: number
}

export interface PlaceResult {
  name: string
  address: string
  lat: number
  lng: number
  type: string
}

export function weatherLabel(code: number): string {
  if (code === 0) return 'Céu limpo'
  if (code <= 2) return 'Parcialmente nublado'
  if (code === 3) return 'Nublado'
  if (code === 45 || code === 48) return 'Nevoeiro'
  if (code >= 51 && code <= 55) return 'Garoa'
  if (code >= 56 && code <= 57) return 'Garoa gelada'
  if (code >= 61 && code <= 65) return 'Chuva'
  if (code === 66 || code === 67) return 'Chuva gelada'
  if (code >= 71 && code <= 77) return 'Neve'
  if (code >= 80 && code <= 82) return 'Pancadas de chuva'
  if (code === 85 || code === 86) return 'Pancadas de neve'
  if (code === 95) return 'Tempestade'
  if (code >= 96 && code <= 99) return 'Tempestade com granizo'
  return 'Indefinido'
}

export async function fetchForecast(lat: number, lng: number, days = 7): Promise<DailyForecast[]> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    daily: 'temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,wind_speed_10m_max',
    timezone: 'auto',
    forecast_days: String(days),
  })
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`)
  if (!res.ok) throw new Error('Não foi possível obter a previsão do tempo.')
  const json = await res.json()
  const d = json.daily
  if (!d?.time) return []
  return d.time.map((date: string, i: number) => ({
    date,
    tempMax: Math.round(d.temperature_2m_max[i]),
    tempMin: Math.round(d.temperature_2m_min[i]),
    weatherCode: d.weather_code[i],
    weatherLabel: weatherLabel(d.weather_code[i]),
    precipProb: d.precipitation_probability_max?.[i] ?? null,
    windMax: Math.round(d.wind_speed_10m_max?.[i] ?? 0),
  }))
}

export async function searchCities(query: string): Promise<CityResult[]> {
  if (query.trim().length < 2) return []
  const params = new URLSearchParams({ name: query.trim(), count: '6', language: 'pt', format: 'json' })
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`)
  if (!res.ok) return []
  const json = await res.json()
  return (json.results ?? []).map((r: Record<string, unknown>) => ({
    name: String(r.name),
    country: (r.country as string) ?? null,
    admin1: (r.admin1 as string) ?? null,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
  }))
}

/** Busca de lugares/endereços via Nominatim (uso moderado, 1 req por busca digitada). */
export async function searchPlaces(query: string): Promise<PlaceResult[]> {
  if (query.trim().length < 3) return []
  const params = new URLSearchParams({
    q: query.trim(),
    format: 'jsonv2',
    limit: '6',
    addressdetails: '1',
    'accept-language': 'pt-BR',
  })
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`)
  if (!res.ok) return []
  const json = (await res.json()) as Array<Record<string, unknown>>
  return json.map((r) => {
    const addr = (r.address ?? {}) as Record<string, unknown>
    const parts = [addr.road, addr.suburb ?? addr.neighbourhood, addr.city ?? addr.town ?? addr.village, addr.state]
      .filter(Boolean)
      .map(String)
    return {
      name: String(r.display_name).split(',')[0],
      address: parts.join(', ') || String(r.display_name),
      lat: Number(r.lat),
      lng: Number(r.lon),
      type: String(r.type ?? ''),
    }
  })
}

export function mapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
}

export function mapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}
