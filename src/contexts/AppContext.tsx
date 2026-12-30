import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { getAdapter } from '../lib/store'
import type { DbAdapter, ListOptions, Row } from '../lib/store'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { uid } from '../lib/format'
import type {
  Activity, AppNotification, Checklist, ChecklistItem, Couple, CoupleMember,
  EventItem, Expense, ExpenseSplit, Invitation, Memory, MemoryComment,
  NotificationPreferences, Outing, Profile, PushSubscriptionRow, SavedPlace,
  SpecialDate, Surprise, SurpriseDetail, TableName, Trip, WishlistItem,
} from '../lib/types'
import { COUPLE_TABLES } from '../lib/store'

// ─────────────────────────── Toasts ───────────────────────────

export interface ToastItem {
  id: string
  message: string
  kind: 'success' | 'error' | 'info'
}

const CREATED_BY_TABLES = new Set<TableName>([
  'couples', 'invitations', 'events', 'trips', 'outings', 'activities', 'expenses',
  'wishlists', 'special_dates', 'memories', 'surprises', 'surprise_details', 'checklists',
])

// ─────────────────────────── Contexto ───────────────────────────

interface DbHelpers {
  list<T extends Row>(table: TableName, opts?: ListOptions): Promise<T[]>
  insert<T extends object = Row>(table: TableName, data: Record<string, unknown>): Promise<T>
  update<T extends Row>(table: TableName, id: string, patch: Record<string, unknown>): Promise<T>
  remove(table: TableName, id: string): Promise<void>
  uploadPhoto(file: File): Promise<string>
  notifyPartner(type: string, title: string, body?: string, link?: string): Promise<void>
}

interface AppContextValue {
  mode: 'supabase' | 'demo'
  adapter: DbAdapter
  db: DbHelpers
  user: Profile | null
  partner: Profile | null
  members: Profile[]
  couple: Couple | null
  authLoading: boolean
  toasts: ToastItem[]
  toast(message: string, kind?: ToastItem['kind']): void
  dismissToast(id: string): void
  signIn(email: string, password: string): Promise<void>
  signUp(name: string, email: string, password: string): Promise<void>
  signOut(): Promise<void>
  resetPassword(email: string): Promise<void>
  changePassword(newPassword: string): Promise<void>
  requestAccountDeletion(): Promise<void>
  forgotPasswordDemo(email: string): boolean
  switchDemoUser(profileId: string): Promise<void>
  createCouple(name: string): Promise<void>
  acceptInvitation(code: string): Promise<void>
  createInvitation(email?: string): Promise<string>
  reloadProfile(): Promise<void>
}

const Ctx = createContext<AppContextValue | null>(null)

function inviteCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)]
  return code
}

export function AppProvider({ children }: { children: ReactNode }) {
  const adapter = useMemo(() => getAdapter(), [])
  const mode = adapter.mode

  const [user, setUser] = useState<Profile | null>(null)
  const [partner, setPartner] = useState<Profile | null>(null)
  const [members, setMembers] = useState<Profile[]>([])
  const [couple, setCouple] = useState<Couple | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const userRef = useRef<Profile | null>(null)
  userRef.current = user
  const coupleRef = useRef<Couple | null>(null)
  coupleRef.current = couple
  const partnerRef = useRef<Profile | null>(null)
  partnerRef.current = partner

  const toast = useCallback((message: string, kind: ToastItem['kind'] = 'success') => {
    const id = uid()
    setToasts((t) => [...t.slice(-3), { id, message, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((t) => t.filter((x) => x.id !== id))
  }, [])

  // ── Carrega perfil + espaço a partir de um Profile ──
  const applyProfile = useCallback(
    async (profile: Profile | null) => {
      if (!profile) {
        setUser(null); setPartner(null); setMembers([]); setCouple(null)
        adapter.setScope(null, null)
        return
      }
      setUser(profile)
      adapter.setScope(profile.id, profile.couple_id)
      if (!profile.couple_id) {
        setPartner(null); setMembers([]); setCouple(null)
        return
      }
      try {
        const couples = await adapter.list<Couple & Row>('couples', {
          filter: { id: profile.couple_id },
        })
        setCouple(couples[0] ?? null)
        const people = await adapter.list<Profile & Row>('profiles', {
          filter: { couple_id: profile.couple_id },
        })
        setMembers(people as Profile[])
        setPartner(people.find((p) => p.id !== profile.id) ?? null)
      } catch {
        /* RLS pode ainda estar propagando; reloadProfile resolve */
      }
    },
    [adapter]
  )

  const reloadProfile = useCallback(async () => {
    const current = userRef.current
    if (!current) return
    const rows = await adapter.list<Profile & Row>('profiles', { filter: { id: current.id } })
    if (rows[0]) await applyProfile(rows[0] as Profile)
  }, [adapter, applyProfile])

  // ── Sessão Supabase ──
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }
    const sb = supabase
    let cancelled = false
    const load = async (userId: string | null) => {
      if (!userId) {
        if (!cancelled) { await applyProfile(null); setAuthLoading(false) }
        return
      }
      // O trigger handle_new_user pode demorar alguns ms após o cadastro.
      let profile: Profile | null = null
      for (let attempt = 0; attempt < 4 && !cancelled; attempt++) {
        const { data } = await sb
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle()
        if (data) {
          profile = data as Profile
          break
        }
        await new Promise((r) => setTimeout(r, 500))
      }
      // Rede de segurança: se o trigger não criou o perfil, criamos a partir
      // dos metadados do usuário do Auth (a RLS permite apenas o próprio id).
      if (!profile && !cancelled) {
        try {
          const { data: u } = await sb.auth.getUser()
          if (u.user) {
            const meta = (u.user.user_metadata ?? {}) as { display_name?: string }
            const fallbackName = meta.display_name || u.user.email?.split('@')[0] || 'Usuário'
            const { data: inserted } = await sb
              .from('profiles')
              .upsert(
                { id: userId, email: u.user.email ?? '', display_name: fallbackName },
                { onConflict: 'id' }
              )
              .select()
              .maybeSingle()
            if (inserted) profile = inserted as Profile
          }
        } catch {
          /* sem perfil ainda — o AuthGate mantém a tela de entrada */
        }
      }
      if (profile && !cancelled) await applyProfile(profile)
      if (!cancelled) setAuthLoading(false)
    }
    void sb.auth.getSession().then(({ data }) => load(data.session?.user?.id ?? null))
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      load(session?.user?.id ?? null)
    })
    return () => { cancelled = true; sub.subscription.unsubscribe() }
  }, [applyProfile])

  // ── Helpers de banco escopados ao espaço ──
  const db = useMemo<DbHelpers>(
    () => ({
      async list(table, opts) {
        return adapter.list(table, opts)
      },
      async insert<T extends object = Row>(table: TableName, data: Record<string, unknown>) {
        const row: Record<string, unknown> = { id: uid(), ...data }
        const u = userRef.current
        const c = coupleRef.current
        if (c && COUPLE_TABLES.has(table) && table !== 'couples') row.couple_id = c.id
        if (u && CREATED_BY_TABLES.has(table)) row.created_by = u.id
        return adapter.insert(table, row) as unknown as Promise<T>
      },
      async update(table, id, patch) {
        return adapter.update(table, id, patch)
      },
      async remove(table, id) {
        return adapter.remove(table, id)
      },
      async uploadPhoto(file) {
        const u = userRef.current
        const c = coupleRef.current
        if (!u || !c) throw new Error('Você precisa estar em um espaço compartilhado para enviar fotos.')
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          throw new Error('Formato inválido. Envie JPG, PNG ou WebP.')
        }
        if (file.size > 8 * 1024 * 1024) throw new Error('Arquivo muito grande (máx. 8 MB).')
        return adapter.uploadPhoto(file, c.id, u.id)
      },
      async notifyPartner(type, title, body, link) {
        const p = partnerRef.current
        const c = coupleRef.current
        if (!p || !c) return
        await adapter.insert('notifications', {
          id: uid(), couple_id: c.id, user_id: p.id, type, title,
          body: body ?? null, link: link ?? null, is_read: false,
        })
      },
    }),
    [adapter]
  )

  // ── Autenticação ──
  const signIn = useCallback(
    async (email: string, password: string) => {
      const cleanEmail = email.trim().toLowerCase()
      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })
        if (error) {
          throw new Error(
            error.message.includes('Invalid login')
              ? 'E-mail ou senha inválidos.'
              : error.message
          )
        }
        return
      }
      const profiles = await adapter.list<Profile & Row & { password?: string }>('profiles', { filter: {} })
      const found = profiles.find(
        (p) => p.email?.toLowerCase() === cleanEmail && p.password === password
      )
      if (!found) throw new Error('E-mail ou senha inválidos. Na demonstração use ana@together.app / demo1234.')
      await applyProfile(found as Profile)
    },
    [adapter, applyProfile]
  )

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      const cleanEmail = email.trim().toLowerCase()
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { display_name: name },
            // O link de confirmação volta para o endereço atual do app.
            emailRedirectTo: `${window.location.origin}/entrar`,
          },
        })
        if (error) throw new Error(error.message)
        if (!data.session) {
          toast('Cadastro criado! Confirme o e-mail enviado para você e faça login.', 'info')
        }
        return
      }
      const profiles = await adapter.list<Profile & Row>('profiles', { filter: {} })
      if (profiles.some((p) => p.email?.toLowerCase() === cleanEmail)) {
        throw new Error('Este e-mail já está em uso na demonstração.')
      }
      const created = await adapter.insert<Row>('profiles', {
        email: cleanEmail, password, display_name: name, avatar_url: null, couple_id: null,
      })
      await applyProfile(created as unknown as Profile)
    },
    [adapter, applyProfile, toast]
  )

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut()
    await applyProfile(null)
  }, [applyProfile])

  const resetPassword = useCallback(
    async (email: string) => {
      if (supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/configuracoes`,
        })
        if (error) throw new Error(error.message)
        return
      }
      const profiles = await adapter.list<Profile & Row>('profiles', { filter: {} })
      if (!profiles.some((p) => p.email?.toLowerCase() === email.trim().toLowerCase())) {
        throw new Error('E-mail não encontrado na demonstração.')
      }
    },
    [adapter]
  )

  const forgotPasswordDemo = useCallback((_email: string) => true, [])

  const changePassword = useCallback(
    async (newPassword: string) => {
      if (supabase) {
        const { error } = await supabase.auth.updateUser({ password: newPassword })
        if (error) throw new Error(error.message)
        return
      }
      const u = userRef.current
      if (u) await adapter.update('profiles', u.id, { password: newPassword })
    },
    [adapter]
  )

  const requestAccountDeletion = useCallback(async () => {
    if (supabase) {
      const { error } = await supabase.rpc('request_account_deletion')
      if (error) throw new Error(error.message)
      return
    }
    // Demonstração: apenas registra a intenção (nada é apagado em memória).
  }, [])

  const switchDemoUser = useCallback(
    async (profileId: string) => {
      const profiles = await adapter.list<Profile & Row>('profiles', { filter: {} })
      const target = profiles.find((p) => p.id === profileId)
      if (target) await applyProfile(target as Profile)
    },
    [adapter, applyProfile]
  )

  // ── Espaço compartilhado / convites ──
  const createCouple = useCallback(
    async (name: string) => {
      const u = userRef.current
      if (!u) throw new Error('Faça login primeiro.')
      const created = await adapter.insert<Row & Couple>('couples', {
        name: name.trim() || `${u.display_name} & convidado`,
        created_by: u.id,
      })
      await adapter.update('profiles', u.id, { couple_id: created.id })
      await adapter.insert('couple_members', {
        couple_id: created.id, user_id: u.id, role: 'admin',
      })
      await reloadProfile()
    },
    [adapter, reloadProfile]
  )

  const acceptInvitation = useCallback(
    async (code: string) => {
      const u = userRef.current
      if (!u) throw new Error('Faça login primeiro.')
      const clean = code.trim().toUpperCase()
      if (supabase) {
        const { error } = await supabase.rpc('accept_invitation', { invite_code: clean })
        if (error) throw new Error(error.message.includes('invalid') || error.message.toLowerCase().includes('convite') ? error.message : 'Código de convite inválido ou expirado.')
        await reloadProfile()
        return
      }
      const invites = await adapter.list<Row>('invitations', { filter: { code: clean } })
      const invite = invites[0]
      if (!invite || invite.status !== 'pending') throw new Error('Código de convite inválido ou já utilizado.')
      if (invite.expires_at && new Date(String(invite.expires_at)).getTime() < Date.now()) {
        throw new Error('Este convite expirou. Peça um novo código.')
      }
      const members = await adapter.list<Row>('profiles', { filter: { couple_id: invite.couple_id } })
      if (members.length >= 2) throw new Error('Este espaço já tem dois integrantes.')
      await adapter.update('profiles', u.id, { couple_id: invite.couple_id })
      await adapter.insert('couple_members', {
        couple_id: invite.couple_id, user_id: u.id, role: 'member',
      })
      await adapter.update('invitations', String(invite.id), { status: 'accepted' })
      await reloadProfile()
    },
    [adapter, reloadProfile]
  )

  const createInvitation = useCallback(
    async (email?: string) => {
      const c = coupleRef.current
      if (!c) throw new Error('Crie seu espaço primeiro.')
      const code = inviteCode()
      await db.insert('invitations', {
        code,
        email: email?.trim() ? email.trim().toLowerCase() : null,
        status: 'pending',
        expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      })
      if (supabase && email?.trim()) {
        // Edge Function de e-mail (opcional — ver supabase/functions/invite-email)
        supabase.functions
          .invoke('invite-email', { body: { email: email.trim(), code, couple_name: c.name } })
          .catch(() => undefined)
      }
      return code
    },
    [db]
  )

  const value = useMemo<AppContextValue>(
    () => ({
      mode, adapter, db, user, partner, members, couple, authLoading,
      toasts, toast, dismissToast,
      signIn, signUp, signOut, resetPassword, changePassword,
      requestAccountDeletion, forgotPasswordDemo, switchDemoUser,
      createCouple, acceptInvitation, createInvitation, reloadProfile,
    }),
    [
      mode, adapter, db, user, partner, members, couple, authLoading,
      toasts, toast, dismissToast, signIn, signUp, signOut, resetPassword,
      changePassword, requestAccountDeletion, forgotPasswordDemo,
      switchDemoUser, createCouple, acceptInvitation, createInvitation, reloadProfile,
    ]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useApp deve ser usado dentro de <AppProvider>.')
  return ctx
}

type TableRowMap = {
  profiles: Profile
  couples: Couple
  couple_members: CoupleMember
  invitations: Invitation
  events: EventItem
  trips: Trip
  outings: Outing
  activities: Activity
  expenses: Expense
  expense_splits: ExpenseSplit
  expense_attachments: Row
  saved_places: SavedPlace
  wishlists: WishlistItem
  special_dates: SpecialDate
  memories: Memory
  memory_comments: MemoryComment
  notifications: AppNotification
  notification_preferences: NotificationPreferences
  surprises: Surprise
  surprise_details: SurpriseDetail
  checklists: Checklist
  checklist_items: ChecklistItem
  push_subscriptions: PushSubscriptionRow
}

/** Hook reativo de tabela (Realtime no Supabase; emissor local na demo). */
export function useTable<K extends TableName>(
  table: K,
  filter?: Record<string, unknown>
): { rows: TableRowMap[K][]; loading: boolean; error: string | null; refresh: () => Promise<void> }
export function useTable<T extends Row>(
  table: TableName,
  filter?: Record<string, unknown>
): { rows: T[]; loading: boolean; error: string | null; refresh: () => Promise<void> }
export function useTable(table: TableName, filter?: Record<string, unknown>) {
  const { db, adapter, user, couple } = useApp()
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const filterJson = filter ? JSON.stringify(filter) : ''
  const refreshRef = useRef<(() => Promise<void>) | null>(null)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      const f = filterJson ? (JSON.parse(filterJson) as Record<string, unknown>) : undefined
      const data = await db.list(table, f ? { filter: f } : undefined)
      setRows(data as Row[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar os dados.')
    } finally {
      setLoading(false)
    }
  }, [db, table, filterJson])

  refreshRef.current = refresh

  useEffect(() => {
    setLoading(true)
    void refresh()
    const unsub = adapter.subscribe(() => void refreshRef.current?.())
    return unsub
  }, [adapter, refresh, user?.id, couple?.id])

  return { rows, loading, error, refresh }
}

/** Relógio compartilhado para contagens regressivas (atualiza a cada segundo). */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export function Toaster() {
  const { toasts, dismissToast } = useApp()
  return (
    <div className="pointer-events-none fixed bottom-24 right-4 z-[90] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 sm:bottom-6">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            className="glass pointer-events-auto flex items-start gap-3 rounded-2xl border border-line px-4 py-3 shadow-2xl shadow-black/50"
          >
            {t.kind === 'success' && <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />}
            {t.kind === 'error' && <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />}
            {t.kind === 'info' && <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" />}
            <p className="flex-1 text-sm leading-snug text-slate-100">{t.message}</p>
            <button
              onClick={() => dismissToast(t.id)}
              className="rounded-full p-1 text-mut transition hover:bg-white/10 hover:text-white"
              aria-label="Fechar aviso"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export const isDemo = !isSupabaseConfigured
