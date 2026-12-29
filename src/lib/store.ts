// ─────────────────────────────────────────────────────────────
// Together — camada de dados (adaptador único para todo o app)
//
// • Modo PRODUÇÃO: Supabase real (PostgreSQL + RLS + Realtime + Storage).
// • Modo DEMONSTRAÇÃO: memória apenas (nenhum dado é persistido no
//   navegador — sem localStorage). Usado somente enquanto as variáveis
//   VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY não são configuradas.
//
// A proteção do Modo Surpresa é aplicada AQUI nas leituras (e, em
// produção, também nas políticas RLS — surprise_details nunca é
// entregue ao parceiro antes da revelação).
// ─────────────────────────────────────────────────────────────

import { supabase, isSupabaseConfigured } from './supabase'
import type { TableName } from './types'
import { uid } from './format'

export type Row = Record<string, unknown> & { id: string }

export interface ListOptions {
  filter?: Record<string, unknown>
  orderDesc?: boolean
}

export interface DbAdapter {
  mode: 'supabase' | 'demo'
  setScope(userId: string | null, coupleId: string | null): void
  list<T extends Row>(table: TableName, opts?: ListOptions): Promise<T[]>
  insert<T extends Row>(table: TableName, row: Record<string, unknown>): Promise<T>
  update<T extends Row>(table: TableName, id: string, patch: Record<string, unknown>): Promise<T>
  remove(table: TableName, id: string): Promise<void>
  /** Notifica ouvintes (Realtime no Supabase; emissor local na demonstração). */
  subscribe(cb: () => void): () => void
  uploadPhoto(file: File, coupleId: string, userId: string): Promise<string>
}

/**
 * Regra de visibilidade do Modo Surpresa (espelha a RLS de produção):
 * o criador sempre vê; qualquer outra pessoa só vê após reveal_at.
 */
export function canViewSurpriseDetail(opts: {
  createdBy: string
  currentUserId: string | null
  revealAt: string
  now?: Date
}): boolean {
  if (opts.currentUserId && opts.createdBy === opts.currentUserId) return true
  const now = opts.now ?? new Date()
  return new Date(opts.revealAt).getTime() <= now.getTime()
}

const COUPLE_TABLES = new Set<TableName>([
  'profiles', 'couple_members', 'invitations', 'events', 'trips', 'outings',
  'activities', 'expenses', 'expense_splits', 'expense_attachments', 'saved_places',
  'wishlists', 'special_dates', 'memories', 'memory_comments', 'notifications',
  'notification_preferences', 'surprises', 'surprise_details', 'checklists', 'checklist_items',
  'push_subscriptions',
])

// ───────────────────────── Supabase ─────────────────────────

class SupabaseAdapter implements DbAdapter {
  mode = 'supabase' as const
  private coupleId: string | null = null
  private channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null
  private listeners = new Set<() => void>()

  setScope(_userId: string | null, coupleId: string | null) {
    void _userId
    this.coupleId = coupleId
    this.ensureChannel()
  }

  private ensureChannel() {
    if (!supabase || this.channel) return
    this.channel = supabase
      .channel('together-realtime')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => {
        this.listeners.forEach((cb) => cb())
      })
      .subscribe()
  }

  async list<T extends Row>(table: TableName, opts?: ListOptions): Promise<T[]> {
    if (!supabase) return []
    let query = supabase.from(table).select('*')
    if (opts?.filter) {
      for (const [k, v] of Object.entries(opts.filter)) {
        if (v !== undefined && v !== null) query = query.eq(k, v as never)
      }
    } else if (this.coupleId && COUPLE_TABLES.has(table)) {
      query = query.eq('couple_id', this.coupleId)
    }
    if (opts?.orderDesc !== false) query = query.order('created_at', { ascending: false })
    const { data, error } = await query
    if (error) throw new Error(error.message)
    return (data ?? []) as T[]
  }

  async insert<T extends Row>(table: TableName, row: Record<string, unknown>): Promise<T> {
    if (!supabase) throw new Error('Supabase não configurado.')
    const { data, error } = await supabase.from(table).insert(row).select().single()
    if (error) throw new Error(error.message)
    return data as T
  }

  async update<T extends Row>(table: TableName, id: string, patch: Record<string, unknown>): Promise<T> {
    if (!supabase) throw new Error('Supabase não configurado.')
    const { data, error } = await supabase.from(table).update(patch).eq('id', id).select().single()
    if (error) throw new Error(error.message)
    return data as T
  }

  async remove(table: TableName, id: string): Promise<void> {
    if (!supabase) throw new Error('Supabase não configurado.')
    const { error } = await supabase.from(table).delete().eq('id', id)
    if (error) throw new Error(error.message)
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb)
    this.ensureChannel()
    return () => {
      this.listeners.delete(cb)
    }
  }

  async uploadPhoto(file: File, coupleId: string, userId: string): Promise<string> {
    if (!supabase) throw new Error('Supabase não configurado.')
    const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase()
    const path = `${coupleId}/${userId}/${uid()}.${ext}`
    const { error } = await supabase.storage.from('photos').upload(path, file, { contentType: file.type })
    if (error) throw new Error(error.message)
    const { data } = supabase.storage.from('photos').getPublicUrl(path)
    return data.publicUrl
  }
}

// ─────────────────── Demonstração (memória) ───────────────────

type Tables = Record<string, Row[]>

class DemoAdapter implements DbAdapter {
  mode = 'demo' as const
  private tables: Tables
  private userId: string | null = null
  private coupleId: string | null = null
  private listeners = new Set<() => void>()

  constructor(seed: Tables) {
    this.tables = seed
  }

  setScope(userId: string | null, coupleId: string | null) {
    this.userId = userId
    this.coupleId = coupleId
  }

  private emit() {
    this.listeners.forEach((cb) => cb())
  }

  /** Acesso bruto (somente para auth da demonstração). */
  raw(table: TableName): Row[] {
    return this.tables[table] ?? []
  }

  async list<T extends Row>(table: TableName, opts?: ListOptions): Promise<T[]> {
    let rows = [...(this.tables[table] ?? [])]
    if (opts?.filter) {
      for (const [k, v] of Object.entries(opts.filter)) {
        if (v !== undefined) rows = rows.filter((r) => r[k] === v)
      }
    } else if (this.coupleId && COUPLE_TABLES.has(table)) {
      rows = rows.filter((r) => r.couple_id === this.coupleId || r.id === this.userId)
    }

    // Proteção do Modo Surpresa na leitura (espelha a RLS de produção):
    if (table === 'surprise_details') {
      const surprises = this.tables['surprises'] ?? []
      rows = rows.filter((r) => {
        const s = surprises.find((x) => x.id === r.surprise_id)
        if (!s) return false
        return canViewSurpriseDetail({
          createdBy: String(r.created_by),
          currentUserId: this.userId,
          revealAt: String(s.reveal_at),
        })
      })
    }
    if (opts?.orderDesc !== false) {
      rows.sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
    }
    // Devolve cópias para não vazar mutações externas.
    return rows.map((r) => ({ ...r })) as T[]
  }

  async insert<T extends Row>(table: TableName, row: Record<string, unknown>): Promise<T> {
    const full = { id: uid(), created_at: new Date().toISOString(), ...row } as Row
    this.tables[table] = [full, ...(this.tables[table] ?? [])]
    this.emit()
    return { ...full } as T
  }

  async update<T extends Row>(table: TableName, id: string, patch: Record<string, unknown>): Promise<T> {
    const arr = this.tables[table] ?? []
    const idx = arr.findIndex((r) => r.id === id)
    if (idx >= 0) arr[idx] = { ...arr[idx], ...patch }
    this.emit()
    return arr[idx] as T
  }

  async remove(table: TableName, id: string): Promise<void> {
    this.tables[table] = (this.tables[table] ?? []).filter((r) => r.id !== id)
    this.emit()
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }

  async uploadPhoto(file: File): Promise<string> {
    // Demonstração: lê o arquivo como data URL apenas para exibição em memória.
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'))
      reader.readAsDataURL(file)
    })
  }
}

// ───────────────────────── Semente demo ─────────────────────────

const IMG = (id: string, w = 1600) =>
  `https://images.unsplash.com/${id}?q=80&w=${w}&auto=format&fit=crop`

function daysISO(n: number, hour = 12, min = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  d.setHours(hour, min, 0, 0)
  return d.toISOString()
}

function dateOnlyISO(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function buildDemoSeed(): Tables {
  const COUPLE = 'couple-demo'
  const ANA = 'user-ana'
  const GUSTAVO = 'user-gustavo'
  const TRIP = 'trip-gramado'
  const OUT_JANTAR = 'outing-jantar'
  const OUT_LAGO = 'outing-lago-negro'

  return {
    couples: [
      { id: COUPLE, name: 'Ana Clara & Gustavo', created_by: ANA, created_at: daysISO(-400) },
    ],
    profiles: [
      {
        id: ANA, email: 'ana@together.app', password: 'demo1234',
        display_name: 'Ana Clara Souza', avatar_url: IMG('photo-1494790108377-be9c29b29330', 200),
        couple_id: COUPLE, created_at: daysISO(-400),
      },
      {
        id: GUSTAVO, email: 'gustavo@together.app', password: 'demo1234',
        display_name: 'Gustavo Almeida', avatar_url: IMG('photo-1500648767791-00dcc994a43e', 200),
        couple_id: COUPLE, created_at: daysISO(-399),
      },
    ],
    couple_members: [
      { id: uid(), couple_id: COUPLE, user_id: ANA, role: 'admin', joined_at: daysISO(-400), created_at: daysISO(-400) },
      { id: uid(), couple_id: COUPLE, user_id: GUSTAVO, role: 'admin', joined_at: daysISO(-399), created_at: daysISO(-399) },
    ],
    invitations: [],
    trips: [
      {
        id: TRIP, couple_id: COUPLE, name: 'Gramado & Canela', created_by: ANA,
        description: 'Dias frios na serra, fondue, vinho e o Lago Negro ao entardecer. A cabine já está reservada no centro — roteiro livre para curtir sem pressa.',
        destination: 'Gramado, RS', lat: -29.3787, lng: -50.8751,
        starts_at: dateOnlyISO(18), ends_at: dateOnlyISO(23),
        budget_cents: 450000, cover_url: IMG('photo-1467269204594-9661b134dd2b'),
        status: 'planned', created_at: daysISO(-6),
      },
      {
        id: 'trip-praia', couple_id: COUPLE, name: 'Praia do Rosa — fim de semana', created_by: GUSTAVO,
        description: 'Verão, praia e pôr do sol no centro da Praia do Rosa.',
        destination: 'Praia do Rosa, SC', lat: -28.0256, lng: -48.6494,
        starts_at: dateOnlyISO(64), ends_at: dateOnlyISO(67),
        budget_cents: 260000, cover_url: IMG('photo-1507525428034-b723cf961d3e'),
        status: 'planned', created_at: daysISO(-2),
      },
    ],
    outings: [
      {
        id: OUT_JANTAR, couple_id: COUPLE, trip_id: null, name: 'Jantar no restaurante italiano',
        description: 'Reserva para dois perto de casa. Mesa na varanda, se o tempo ajudar.',
        notes: 'Chegar 15 min antes. Código da reserva no e-mail.',
        address: 'Rua das Hortênsias, 1200 — Sorocaba, SP', lat: -23.5029, lng: -47.5107,
        starts_at: daysISO(3, 20, 0), ends_at: daysISO(3, 22, 30),
        budget_cents: 45000, cover_url: IMG('photo-1414235077428-338989a2e8c0'),
        transport: 'Uber (ida e volta)', lodging: null, status: 'planned',
        created_by: GUSTAVO, created_at: daysISO(-1),
      },
      {
        id: OUT_LAGO, couple_id: COUPLE, trip_id: TRIP, name: 'Passeio pelo Lago Negro',
        description: 'Aluguel de pedalinho, caminhada pela trilha e chocolate quente no café ao lado.',
        notes: 'Levar agasalho leve. Ingressos do pedalinho comprados online.',
        address: 'Lago Negro, Gramado — RS', lat: -29.3489, lng: -50.8497,
        starts_at: daysISO(19, 15, 0), ends_at: daysISO(19, 18, 30),
        budget_cents: 30000, cover_url: IMG('photo-1506905925346-21bda4d32df4'),
        transport: 'Carro alugado', lodging: 'Cabana reservada no centro', status: 'planned',
        created_by: ANA, created_at: daysISO(-4),
      },
    ],
    activities: [
      { id: uid(), couple_id: COUPLE, outing_id: OUT_JANTAR, title: 'Chegada e drinques no bar', starts_at: daysISO(3, 19, 45), ends_at: daysISO(3, 20, 15), location: 'Bar do restaurante', category: 'Chegada', estimated_cost_cents: 6000, done: false, sort_order: 1, created_by: GUSTAVO, created_at: daysISO(-1) },
      { id: uid(), couple_id: COUPLE, outing_id: OUT_JANTAR, title: 'Jantar principal', starts_at: daysISO(3, 20, 15), ends_at: daysISO(3, 22, 0), location: 'Varanda', category: 'Refeição', estimated_cost_cents: 32000, done: false, sort_order: 2, created_by: GUSTAVO, created_at: daysISO(-1) },
      { id: uid(), couple_id: COUPLE, outing_id: OUT_LAGO, title: 'Pedalinho no Lago Negro', starts_at: daysISO(19, 15, 30), ends_at: daysISO(19, 16, 30), location: 'Lago Negro', category: 'Atração', estimated_cost_cents: 12000, done: false, sort_order: 1, created_by: ANA, created_at: daysISO(-4) },
      { id: uid(), couple_id: COUPLE, outing_id: OUT_LAGO, title: 'Trilha ao redor do lago', starts_at: daysISO(19, 16, 45), ends_at: daysISO(19, 17, 45), location: 'Trilha do Lago Negro', category: 'Natureza', estimated_cost_cents: 0, done: false, sort_order: 2, created_by: ANA, created_at: daysISO(-4) },
      { id: uid(), couple_id: COUPLE, outing_id: OUT_LAGO, title: 'Chocolate quente & petit gâteau', starts_at: daysISO(19, 18, 0), ends_at: daysISO(19, 18, 30), location: 'Café ao lado do lago', category: 'Refeição', estimated_cost_cents: 8000, done: false, sort_order: 3, created_by: ANA, created_at: daysISO(-4) },
    ],
    events: [
      {
        id: 'evt-jantar', couple_id: COUPLE, title: 'Jantar no restaurante italiano', category: 'passeio',
        description: 'Reserva para dois — mesa na varanda.', starts_at: daysISO(3, 20, 0), ends_at: daysISO(3, 22, 30),
        location: 'Rua das Hortênsias, 1200 — Sorocaba, SP', lat: -23.5029, lng: -47.5107,
        color: '#3985F5', status: 'confirmed', recurrence: 'none', recurrence_until: null,
        reminder_minutes: 120, created_by: GUSTAVO, created_at: daysISO(-1),
      },
      {
        id: 'evt-voo', couple_id: COUPLE, title: 'Voo para Gramado', category: 'viagem',
        description: 'Embarque 1h antes. Bagagem de mão + mala despachada.',
        starts_at: daysISO(18, 8, 5), ends_at: daysISO(18, 10, 40),
        location: 'GRU → POA', lat: null, lng: null,
        color: '#F59E0B', status: 'planned', recurrence: 'none', recurrence_until: null,
        reminder_minutes: 1440, created_by: ANA, created_at: daysISO(-5),
      },
      {
        id: 'evt-aniversario', couple_id: COUPLE, title: 'Aniversário do primeiro encontro', category: 'data_especial',
        description: 'Comemorar no mesmo café onde a gente se conheceu.',
        starts_at: daysISO(12, 19, 0), ends_at: daysISO(12, 21, 0),
        location: 'Café Central', lat: null, lng: null,
        color: '#EC4899', status: 'planned', recurrence: 'yearly', recurrence_until: null,
        reminder_minutes: 1440, created_by: ANA, created_at: daysISO(-30),
      },
    ],
    expenses: [
      {
        id: 'exp-hospedagem', couple_id: COUPLE, outing_id: null, trip_id: TRIP,
        description: 'Cabana em Gramado (5 noites)', category: 'Hospedagem',
        amount_cents: 189900, paid_by: ANA, paid_at: dateOnlyISO(-2), status: 'paid', split_mode: 'equal',
        receipt_url: null, created_by: ANA, created_at: daysISO(-2),
      },
      {
        id: 'exp-aluguel', couple_id: COUPLE, outing_id: OUT_LAGO, trip_id: TRIP,
        description: 'Carro alugado — final de semana', category: 'Transporte',
        amount_cents: 64000, paid_by: GUSTAVO, paid_at: dateOnlyISO(-1), status: 'paid', split_mode: 'equal',
        receipt_url: null, created_by: GUSTAVO, created_at: daysISO(-1),
      },
      {
        id: 'exp-mercado', couple_id: COUPLE, outing_id: null, trip_id: null,
        description: 'Compras do mês — mercado', category: 'Alimentação',
        amount_cents: 48230, paid_by: GUSTAVO, paid_at: dateOnlyISO(-3), status: 'paid', split_mode: 'equal',
        receipt_url: null, created_by: GUSTAVO, created_at: daysISO(-3),
      },
      {
        id: 'exp-reserva', couple_id: COUPLE, outing_id: OUT_JANTAR, trip_id: null,
        description: 'Reserva do jantar (sinal)', category: 'Alimentação',
        amount_cents: 10000, paid_by: ANA, paid_at: dateOnlyISO(0), status: 'pending', split_mode: 'equal',
        receipt_url: null, created_by: ANA, created_at: daysISO(0, 9),
      },
    ],
    expense_splits: [
      { id: uid(), couple_id: COUPLE, expense_id: 'exp-hospedagem', user_id: ANA, share_cents: 94950, created_at: daysISO(-2) },
      { id: uid(), couple_id: COUPLE, expense_id: 'exp-hospedagem', user_id: GUSTAVO, share_cents: 94950, created_at: daysISO(-2) },
      { id: uid(), couple_id: COUPLE, expense_id: 'exp-aluguel', user_id: ANA, share_cents: 32000, created_at: daysISO(-1) },
      { id: uid(), couple_id: COUPLE, expense_id: 'exp-aluguel', user_id: GUSTAVO, share_cents: 32000, created_at: daysISO(-1) },
      { id: uid(), couple_id: COUPLE, expense_id: 'exp-mercado', user_id: ANA, share_cents: 24115, created_at: daysISO(-3) },
      { id: uid(), couple_id: COUPLE, expense_id: 'exp-mercado', user_id: GUSTAVO, share_cents: 24115, created_at: daysISO(-3) },
      { id: uid(), couple_id: COUPLE, expense_id: 'exp-reserva', user_id: ANA, share_cents: 5000, created_at: daysISO(0, 9) },
      { id: uid(), couple_id: COUPLE, expense_id: 'exp-reserva', user_id: GUSTAVO, share_cents: 5000, created_at: daysISO(0, 9) },
    ],
    expense_attachments: [],
    saved_places: [
      { id: uid(), couple_id: COUPLE, name: 'Fondue La Caceria', category: 'restaurante', address: 'Av. Borges de Medeiros, 7870 — Gramado, RS', lat: -29.3755, lng: -50.8772, notes: 'Reservar com 1 semana de antecedência', favorite: true, url: null, created_at: daysISO(-6) },
      { id: uid(), couple_id: COUPLE, name: 'Hotel Serra Azul', category: 'hospedagem', address: 'Gramado, RS', lat: -29.379, lng: -50.876, notes: 'Alternativa perto do centro', favorite: false, url: null, created_at: daysISO(-6) },
      { id: uid(), couple_id: COUPLE, name: 'Mini Mundo', category: 'atracao', address: 'Rua Horácio Cardoso, 291 — Gramado, RS', lat: -29.3736, lng: -50.8831, notes: null, favorite: true, url: null, created_at: daysISO(-5) },
    ],
    wishlists: [
      { id: uid(), couple_id: COUPLE, name: 'Aurora boreal na Islândia', description: 'Caçar a aurora boreal em Reykjavík e dirigir pela Ring Road.', photo_url: IMG('photo-1531366936337-7c912a4589a7'), location: 'Islândia', category: 'Viagem internacional', priority: 'alta', estimated_cost_cents: 3800000, url: null, status: 'wish', created_by: ANA, created_at: daysISO(-20) },
      { id: uid(), couple_id: COUPLE, name: 'Pôr do sol no Arpoador', description: 'Levar a toalha xadrez e a garrafa de vinho que ganhamos.', photo_url: IMG('photo-1507525428034-b723cf961d3e'), location: 'Rio de Janeiro, RJ', category: 'Passeio', priority: 'media', estimated_cost_cents: 80000, url: null, status: 'wish', created_by: GUSTAVO, created_at: daysISO(-10) },
      { id: uid(), couple_id: COUPLE, name: 'Café da manhã na cama', description: 'Panquecas, morango e café passado na hora — sem celular na mesa.', photo_url: IMG('photo-1495474472287-4d71bcdd2085'), location: 'Em casa', category: 'Encontro', priority: 'baixa', estimated_cost_cents: 12000, url: null, status: 'done', created_by: GUSTAVO, created_at: daysISO(-40) },
    ],
    special_dates: [
      { id: uid(), couple_id: COUPLE, name: 'Primeiro encontro', date: `${new Date().getFullYear() - 3}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`, yearly: true, notes: 'No Café Central, às 19h.', reminder_days: 3, created_by: ANA, created_at: daysISO(-100) },
      { id: uid(), couple_id: COUPLE, name: 'Aniversário do Gustavo', date: `1996-${dateOnlyISO(40).slice(5)}`, yearly: true, notes: 'Ele ama bolo de chocolate.', reminder_days: 7, created_by: ANA, created_at: daysISO(-100) },
      { id: uid(), couple_id: COUPLE, name: 'Início do namoro', date: daysISO(-65536).slice(0, 10), yearly: true, notes: 'Comemorar com a viagem dos sonhos.', reminder_days: 5, created_by: GUSTAVO, created_at: daysISO(-90) },
    ],
    memories: [
      { id: 'mem-1', couple_id: COUPLE, outing_id: null, trip_id: null, photo_url: IMG('photo-1516589178581-6cd7833ae3b2'), caption: 'Nosso primeiro fim de semana fora — sem pressa, sem roteiro.', taken_at: daysISO(-64), location: 'Campos do Jordão, SP', created_by: ANA, created_at: daysISO(-64) },
      { id: 'mem-2', couple_id: COUPLE, outing_id: null, trip_id: null, photo_url: IMG('photo-1469854523086-cc02fe5d8800'), caption: 'Road trip para o litoral, carro cheio de lanche e playlist antiga.', taken_at: daysISO(-120), location: 'Rodovia Rio-Santos', created_by: GUSTAVO, created_at: daysISO(-120) },
      { id: 'mem-3', couple_id: COUPLE, outing_id: null, trip_id: null, photo_url: IMG('photo-1414235077428-338989a2e8c0'), caption: 'O jantar em que você disse “sim” para a próxima viagem.', taken_at: daysISO(-200), location: 'Restaurante italiano', created_by: ANA, created_at: daysISO(-200) },
    ],
    memory_comments: [
      { id: uid(), couple_id: COUPLE, memory_id: 'mem-1', user_id: GUSTAVO, body: 'Melhor café da manhã daquela viagem foi o seu. ❤️', created_at: daysISO(-63) },
    ],
    checklists: [
      { id: 'chk-gramado', couple_id: COUPLE, outing_id: OUT_LAGO, title: 'Checklist — Lago Negro', created_by: ANA, created_at: daysISO(-4) },
    ],
    checklist_items: [
      { id: uid(), couple_id: COUPLE, checklist_id: 'chk-gramado', outing_id: OUT_LAGO, label: 'Ingressos do pedalinho', done: true, sort_order: 1, created_at: daysISO(-4) },
      { id: uid(), couple_id: COUPLE, checklist_id: 'chk-gramado', outing_id: OUT_LAGO, label: 'Agasalhos leves', done: true, sort_order: 2, created_at: daysISO(-4) },
      { id: uid(), couple_id: COUPLE, checklist_id: 'chk-gramado', outing_id: OUT_LAGO, label: 'Câmera fotográfica', done: false, sort_order: 3, created_at: daysISO(-4) },
      { id: uid(), couple_id: COUPLE, checklist_id: 'chk-gramado', outing_id: OUT_LAGO, label: 'Carregador portátil', done: false, sort_order: 4, created_at: daysISO(-4) },
    ],
    surprises: [
      {
        id: 'surprise-1', couple_id: COUPLE, event_id: 'evt-jantar', created_by: GUSTAVO,
        visible_title: 'Uma surpresa está sendo preparada…', visible_message: 'Confie no plano. Só apareça no horário combinado.',
        reveal_at: daysISO(3, 18, 0), created_at: daysISO(-2),
      },
    ],
    surprise_details: [
      {
        id: 'surprise-detail-1', couple_id: COUPLE, surprise_id: 'surprise-1', created_by: GUSTAVO,
        hidden_title: 'Jantar surpresa à luz de velas', hidden_description: 'Reservei a mesa da varanda e pedi para deixarem o seu prato favorito avisado ao maître.',
        location: 'Restaurante italiano — mesa na varanda', notes: 'Se chover, remapeamos para dentro. Levar o vestido azul.',
        created_at: daysISO(-2),
      },
    ],
    notifications: [
      { id: uid(), couple_id: COUPLE, user_id: ANA, type: 'expense', title: 'Nova despesa registrada', body: 'Gustavo registrou “Carro alugado — final de semana”.', link: '/financas', is_read: false, created_at: daysISO(-1, 21) },
      { id: uid(), couple_id: COUPLE, user_id: ANA, type: 'surprise', title: 'Você recebeu uma surpresa', body: 'Há algo sendo preparado para vocês dois. Detalhes revelados em breve.', link: '/surpresas', is_read: false, created_at: daysISO(-2, 19) },
      { id: uid(), couple_id: COUPLE, user_id: GUSTAVO, type: 'expense', title: 'Nova despesa registrada', body: 'Ana registrou “Cabana em Gramado (5 noites)”.', link: '/financas', is_read: true, created_at: daysISO(-2, 10) },
    ],
    notification_preferences: [
      { id: uid(), couple_id: COUPLE, user_id: ANA, push_enabled: true, in_app_enabled: true, event_reminders: true, expense_alerts: true, special_dates: true, surprises: true, created_at: daysISO(-400) },
      { id: uid(), couple_id: COUPLE, user_id: GUSTAVO, push_enabled: true, in_app_enabled: true, event_reminders: true, expense_alerts: true, special_dates: true, surprises: true, created_at: daysISO(-399) },
    ],
  }
}

// Singleton do adaptador (demo semeado UMA vez por carregamento da página)
let singleton: DbAdapter | null = null

export function getAdapter(): DbAdapter {
  if (!singleton) {
    singleton = isSupabaseConfigured
      ? new SupabaseAdapter()
      : new DemoAdapter(buildDemoSeed())
  }
  return singleton
}

export { COUPLE_TABLES }
