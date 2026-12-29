// ─────────────────────────────────────────────────────────────
// Together — tipos do domínio (espelham o schema PostgreSQL)
// Valores monetários: SEMPRE em centavos inteiros (amount_cents)
// ─────────────────────────────────────────────────────────────

export interface Profile {
  id: string
  email: string
  display_name: string
  avatar_url: string | null
  couple_id: string | null
  created_at: string
}

export interface Couple {
  id: string
  name: string
  created_by: string
  created_at: string
}

export interface CoupleMember {
  id: string
  couple_id: string
  user_id: string
  role: string
  joined_at: string
}

export interface Invitation {
  id: string
  couple_id: string
  code: string
  email: string | null
  status: 'pending' | 'accepted' | 'expired' | 'revoked'
  expires_at: string | null
  created_by: string
  created_at: string
}

export type EventCategory = 'viagem' | 'passeio' | 'encontro' | 'aniversario' | 'data_especial' | 'surpresa' | 'outro'
export type Recurrence = 'none' | 'weekly' | 'monthly' | 'yearly'

export interface EventItem {
  id: string
  couple_id: string
  title: string
  description: string | null
  category: EventCategory
  starts_at: string
  ends_at: string | null
  location: string | null
  lat: number | null
  lng: number | null
  color: string
  status: 'planned' | 'confirmed' | 'done' | 'cancelled'
  recurrence: Recurrence
  recurrence_until: string | null
  reminder_minutes: number
  created_by: string
  created_at: string
}

export interface Trip {
  id: string
  couple_id: string
  name: string
  description: string | null
  destination: string | null
  lat: number | null
  lng: number | null
  starts_at: string | null // YYYY-MM-DD
  ends_at: string | null
  budget_cents: number
  cover_url: string | null
  status: 'planned' | 'active' | 'done' | 'cancelled'
  created_by: string
  created_at: string
}

export interface Outing {
  id: string
  couple_id: string
  trip_id: string | null
  name: string
  description: string | null
  notes: string | null
  address: string | null
  lat: number | null
  lng: number | null
  starts_at: string | null
  ends_at: string | null
  budget_cents: number
  cover_url: string | null
  transport: string | null
  lodging: string | null
  status: 'planned' | 'active' | 'done' | 'cancelled'
  created_by: string
  created_at: string
}

export interface Activity {
  id: string
  couple_id: string
  outing_id: string
  title: string
  description: string | null
  starts_at: string | null
  ends_at: string | null
  location: string | null
  lat: number | null
  lng: number | null
  category: string
  estimated_cost_cents: number
  done: boolean
  sort_order: number
  created_by: string
  created_at: string
}

export type SplitMode = 'equal' | 'custom' | 'payer'

export interface Expense {
  id: string
  couple_id: string
  outing_id: string | null
  trip_id: string | null
  description: string
  category: string
  amount_cents: number
  paid_by: string
  paid_at: string // YYYY-MM-DD
  status: 'paid' | 'pending'
  split_mode: SplitMode
  receipt_url: string | null
  created_by: string
  created_at: string
}

export interface ExpenseSplit {
  id: string
  couple_id: string
  expense_id: string
  user_id: string
  share_cents: number
  created_at: string
}

export type PlaceCategory = 'restaurante' | 'atracao' | 'hospedagem' | 'transporte' | 'outro'

export interface SavedPlace {
  id: string
  couple_id: string
  name: string
  category: PlaceCategory
  address: string | null
  lat: number | null
  lng: number | null
  notes: string | null
  favorite: boolean
  url: string | null
  created_at: string
}

export interface WishlistItem {
  id: string
  couple_id: string
  name: string
  description: string | null
  photo_url: string | null
  location: string | null
  category: string
  priority: 'alta' | 'media' | 'baixa'
  estimated_cost_cents: number
  url: string | null
  status: 'wish' | 'planned' | 'done'
  created_by: string
  created_at: string
}

export interface SpecialDate {
  id: string
  couple_id: string
  name: string
  // ISO date. Quando yearly=true, apenas mês/dia importam (repetição anual).
  date: string
  yearly: boolean
  notes: string | null
  reminder_days: number
  created_by: string
  created_at: string
}

export interface Memory {
  id: string
  couple_id: string
  outing_id: string | null
  trip_id: string | null
  photo_url: string
  caption: string | null
  taken_at: string | null
  location: string | null
  created_by: string
  created_at: string
}

export interface MemoryComment {
  id: string
  couple_id: string
  memory_id: string
  user_id: string
  body: string
  created_at: string
}

export interface AppNotification {
  id: string
  couple_id: string
  user_id: string // destinatário
  type: string
  title: string
  body: string | null
  link: string | null
  is_read: boolean
  created_at: string
}

export interface NotificationPreferences {
  id: string
  couple_id: string
  user_id: string
  push_enabled: boolean
  in_app_enabled: boolean
  event_reminders: boolean
  expense_alerts: boolean
  special_dates: boolean
  surprises: boolean
}

export interface Surprise {
  id: string
  couple_id: string
  event_id: string | null
  created_by: string
  visible_title: string
  visible_message: string | null
  reveal_at: string
  happens_at?: string | null
  created_at: string
}

/** Detalhes PROTEGIDOS. Nunca devem ser entregues ao parceiro antes da revelação. */
export interface SurpriseDetail {
  id: string
  couple_id: string
  surprise_id: string
  created_by: string
  hidden_title: string
  hidden_description: string | null
  location: string | null
  notes: string | null
  created_at: string
}

export interface Checklist {
  id: string
  couple_id: string
  outing_id: string | null
  title: string
  created_by: string
  created_at: string
}

export interface ChecklistItem {
  id: string
  couple_id: string
  checklist_id: string | null
  outing_id: string | null
  label: string
  done: boolean
  sort_order: number
  created_at: string
}

export interface PushSubscriptionRow {
  id: string
  couple_id: string
  user_id: string
  endpoint: string
  keys: { p256dh: string; auth: string }
  created_at: string
}

export type TableName =
  | 'profiles' | 'couples' | 'couple_members' | 'invitations' | 'events'
  | 'trips' | 'outings' | 'activities' | 'expenses' | 'expense_splits'
  | 'expense_attachments' | 'saved_places' | 'wishlists' | 'special_dates'
  | 'memories' | 'memory_comments' | 'notifications' | 'notification_preferences'
  | 'surprises' | 'surprise_details' | 'checklists' | 'checklist_items' | 'push_subscriptions'
