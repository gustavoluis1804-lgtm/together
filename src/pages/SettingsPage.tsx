import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BellRing, Copy, Download, KeyRound, Loader2, LogOut, Mail, ShieldAlert,
  Sparkles, TicketCheck, Trash2, Users,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import {
  Avatar, Card, ConfirmDialog, Field, PhotoUpload, SectionTitle, btnVariant, inputCls,
} from '../components/ui'
import type { TableName } from '../lib/types'
import { cn } from '../lib/cn'

function Toggle({
  checked, onChange, label, description,
}: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition hover:bg-white/[0.03]"
    >
      <span className={cn('relative h-6.5 w-11.5 shrink-0 rounded-full transition-colors', checked ? 'bg-primary' : 'bg-surface3')}>
        <span className={cn('absolute top-0.5 h-5.5 w-5.5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
      <span>
        <span className="block text-sm font-semibold text-white">{label}</span>
        {description && <span className="block text-xs text-mut">{description}</span>}
      </span>
    </button>
  )
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(normalized)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i)
  return output
}

export default function SettingsPage() {
  const {
    user, partner, members, couple, db, toast, signOut, changePassword,
    resetPassword, createInvitation, createCouple, requestAccountDeletion,
    switchDemoUser, mode, reloadProfile,
  } = useApp()
  const navigate = useNavigate()
  const { rows: invitations } = useTable('invitations')
  const { rows: prefsRows } = useTable('notification_preferences', user ? { user_id: user.id } : undefined)

  const [displayName, setDisplayName] = useState(user?.display_name ?? '')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatar_url ?? null)
  const [savingProfile, setSavingProfile] = useState(false)

  const [inviteEmail, setInviteEmail] = useState('')
  const [latestCode, setLatestCode] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)

  const [prefs, setPrefs] = useState({
    push_enabled: true, in_app_enabled: true, event_reminders: true,
    expense_alerts: true, special_dates: true, surprises: true,
  })
  const [pushBusy, setPushBusy] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    setDisplayName(user?.display_name ?? '')
    setAvatarUrl(user?.avatar_url ?? null)
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const row = prefsRows[0]
    if (row) {
      setPrefs({
        push_enabled: row.push_enabled, in_app_enabled: row.in_app_enabled,
        event_reminders: row.event_reminders, expense_alerts: row.expense_alerts,
        special_dates: row.special_dates, surprises: row.surprises,
      })
    }
  }, [prefsRows])

  const pendingInvites = useMemo(
    () => invitations.filter((i) => i.status === 'pending'),
    [invitations]
  )

  const saveProfile = async () => {
    if (!user) return
    setSavingProfile(true)
    try {
      await db.update('profiles', user.id, {
        display_name: displayName.trim() || user.display_name,
        avatar_url: avatarUrl,
      })
      await reloadProfile()
      toast('Perfil atualizado.')
    } catch {
      toast('Não foi possível salvar o perfil.', 'error')
    } finally {
      setSavingProfile(false)
    }
  }

  const savePrefs = async (next: typeof prefs) => {
    setPrefs(next)
    if (!user) return
    try {
      const existing = prefsRows[0]
      if (existing) await db.update('notification_preferences', existing.id, next)
      else await db.insert('notification_preferences', { user_id: user.id, ...next })
    } catch {
      toast('Não foi possível salvar as preferências.', 'error')
    }
  }

  const generateInvite = async () => {
    setGenerating(true)
    try {
      const code = await createInvitation(inviteEmail || undefined)
      setLatestCode(code)
      setInviteEmail('')
      toast(inviteEmail ? 'Convite criado e enviado por e-mail (se o serviço estiver ativo).' : 'Convite criado! Envie o código ao seu parceiro(a).')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível gerar o convite.', 'error')
    } finally {
      setGenerating(false)
    }
  }

  const inviteLink = (code: string) => `${window.location.origin}/entrar?convite=${code}`

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(`${label} copiado.`)
    } catch {
      toast('Não foi possível copiar automaticamente.', 'error')
    }
  }

  const enablePush = async () => {
    setPushBusy(true)
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        toast('Este navegador não suporta notificações push. As notificações dentro do app continuam ativas.', 'info')
        return
      }
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        toast('Permissão negada. Você pode ativar depois nas configurações do navegador.', 'error')
        return
      }
      const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
      if (!vapidKey) {
        toast('Permissão concedida. Para receber push, configure VITE_VAPID_PUBLIC_KEY (ver README).', 'info')
        await savePrefs({ ...prefs, push_enabled: true })
        return
      }
      const registration = await navigator.serviceWorker.register('/sw.js')
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey).buffer as ArrayBuffer,
      })
      const json = subscription.toJSON()
      if (user && json.endpoint && json.keys) {
        await db.insert('push_subscriptions', {
          user_id: user.id, endpoint: json.endpoint,
          keys: { p256dh: String(json.keys.p256dh), auth: String(json.keys.auth) },
        })
      }
      await savePrefs({ ...prefs, push_enabled: true })
      toast('Notificações push ativadas neste dispositivo.')
    } catch {
      toast('Não foi possível ativar o push agora.', 'error')
    } finally {
      setPushBusy(false)
    }
  }

  const doChangePassword = async () => {
    if (newPassword.length < 6) { toast('A nova senha precisa ter ao menos 6 caracteres.', 'error'); return }
    if (newPassword !== confirmPassword) { toast('As senhas não coincidem.', 'error'); return }
    try {
      await changePassword(newPassword)
      setNewPassword(''); setConfirmPassword('')
      toast(mode === 'demo' ? 'Senha atualizada na demonstração.' : 'Senha alterada com sucesso.')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível alterar a senha.', 'error')
    }
  }

  const exportData = async () => {
    if (!couple) return
    setExporting(true)
    try {
      const tables: TableName[] = [
        'couples', 'couple_members', 'invitations', 'events', 'trips', 'outings',
        'activities', 'expenses', 'expense_splits', 'expense_attachments', 'saved_places',
        'wishlists', 'special_dates', 'memories', 'memory_comments', 'notifications',
        'notification_preferences', 'surprises', 'checklists', 'checklist_items',
      ]
      // NOTE: surprise_details ficam de fora da exportação compartilhada por segurança;
      // cada criador pode exportar os seus separadamente em produção via RLS.
      const bundle: Record<string, unknown> = { exported_at: new Date().toISOString(), couple: couple.name }
      for (const t of tables) {
        const rows = await db.list(t)
        bundle[t] = rows.map((r) => {
          const copy = { ...r }
          delete copy.password
          return copy
        })
      }
      const people = await db.list('profiles', { filter: { couple_id: couple.id } })
      bundle.profiles = people.map((r) => {
        const copy = { ...r }
        delete copy.password
        return copy
      })
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `together-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast('Backup gerado (JSON).')
    } catch {
      toast('Falha ao exportar os dados.', 'error')
    } finally {
      setExporting(false)
    }
  }

  const doDeleteAccount = async () => {
    try {
      await requestAccountDeletion()
      toast(
        mode === 'demo'
          ? 'Solicitação registrada (demonstração). Em produção, nossa equipe processa a exclusão.'
          : 'Solicitação registrada. Você receberá um e-mail sobre os próximos passos.',
        'info'
      )
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível registrar a solicitação.', 'error')
    }
    setConfirmDelete(false)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SectionTitle title="Configurações" subtitle="Perfil, espaço do casal, notificações e segurança." />

      {/* Perfil */}
      <Card className="p-5 sm:p-6">
        <h3 className="font-bold text-white">Meu perfil</h3>
        <div className="mt-4 grid gap-5 sm:grid-cols-[1fr_220px]">
          <div className="space-y-4">
            <Field label="Nome de exibição">
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={inputCls} />
            </Field>
            <Field label="E-mail">
              <input value={user?.email ?? ''} disabled className={cn(inputCls, 'opacity-60')} />
            </Field>
            <button onClick={() => void saveProfile()} disabled={savingProfile} className={btnVariant('primary')}>
              {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />} Salvar perfil
            </button>
          </div>
          <div>
            <PhotoUpload value={avatarUrl} onChange={(u) => setAvatarUrl(u)} label="Foto de perfil" />
          </div>
        </div>
      </Card>

      {/* Espaço do casal */}
      <Card className="p-5 sm:p-6">
        <h3 className="flex items-center gap-2 font-bold text-white"><Users className="h-4.5 w-4.5 text-primary" /> Nosso espaço</h3>
        {couple ? (
          <>
            <p className="mt-1 text-sm text-mut">
              <strong className="text-white">{couple.name}</strong> • {members.length}/2 integrantes
              {members.length < 2 ? ' — falta um coração 💛' : ' — espaço completo ✓'}
            </p>
            <div className="mt-4 space-y-2">
              {members.map((m) => (
                <div key={m.id} className="flex items-center gap-3 rounded-2xl bg-surface2 px-4 py-3">
                  <Avatar src={m.avatar_url} name={m.display_name} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">
                      {m.display_name} {m.id === user?.id && <span className="text-xs font-medium text-primary">(você)</span>}
                    </p>
                    <p className="truncate text-xs text-mut">{m.email}</p>
                  </div>
                  <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-bold text-sky-300 ring-1 ring-primary/30">
                    {m.id === user?.id ? 'administrador' : 'administrador'}
                  </span>
                </div>
              ))}
            </div>

            {members.length < 2 && (
              <div className="mt-5 rounded-2xl border border-primary/30 bg-primary/[0.06] p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-white">
                  <TicketCheck className="h-4.5 w-4.5 text-primary" /> Convidar seu parceiro(a)
                </p>
                <p className="mt-1 text-sm leading-relaxed text-mut">
                  Gere um código de 6 letras (válido por 7 dias) ou envie por e-mail. Ele(a) cria uma conta
                  e aceita o convite — vocês estarão no mesmo espaço, com permissões equivalentes.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="E-mail do parceiro (opcional)" type="email"
                      className={cn(inputCls, 'pl-10')}
                    />
                  </div>
                  <button onClick={() => void generateInvite()} disabled={generating} className={btnVariant('primary')}>
                    {generating && <Loader2 className="h-4 w-4 animate-spin" />} Gerar convite
                  </button>
                </div>

                {latestCode && (
                  <div className="mt-4 rounded-2xl bg-black/30 p-4">
                    <p className="text-center text-3xl font-extrabold tracking-[0.35em] text-white">{latestCode}</p>
                    <p className="mt-1 text-center text-xs text-mut">válido por 7 dias</p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                      <button onClick={() => void copyText(latestCode, 'Código')} className={btnVariant('soft')}>
                        <Copy className="h-4 w-4" /> Copiar código
                      </button>
                      <button onClick={() => void copyText(inviteLink(latestCode), 'Link')} className={btnVariant('soft')}>
                        <Copy className="h-4 w-4" /> Copiar link de convite
                      </button>
                    </div>
                  </div>
                )}

                {pendingInvites.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {pendingInvites.map((inv) => (
                      <li key={inv.id} className="flex items-center justify-between gap-2 rounded-xl bg-surface2 px-3 py-2 text-sm">
                        <span className="font-mono font-bold tracking-widest text-white">{inv.code}</span>
                        <span className="text-xs text-mut">
                          {inv.email ? `para ${inv.email}` : 'código aberto'}
                          {inv.expires_at ? ` • expira em ${new Date(inv.expires_at).toLocaleDateString('pt-BR')}` : ''}
                        </span>
                        <div className="flex gap-1">
                          <button onClick={() => void copyText(inv.code, 'Código')} className="rounded-lg p-1.5 text-mut transition hover:bg-white/10 hover:text-white" aria-label="Copiar código">
                            <Copy className="h-4 w-4" />
                          </button>
                          <button onClick={() => void db.update('invitations', inv.id, { status: 'revoked' })} className="rounded-lg p-1.5 text-mut transition hover:bg-danger/15 hover:text-red-300" aria-label="Revogar convite">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {mode === 'demo' && partner && (
              <div className="mt-5 rounded-2xl border border-line bg-surface2/60 p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-white"><Sparkles className="h-4 w-4 text-primary" /> Ver com os olhos do parceiro</p>
                <p className="mt-1 text-sm text-mut">
                  Na demonstração você pode alternar de usuário para conferir, por exemplo, o Modo Surpresa
                  escondendo os detalhes de quem não criou.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {members.filter((m) => m.id !== user?.id).map((m) => (
                    <button key={m.id} onClick={() => void switchDemoUser(m.id)} className={btnVariant('soft')}>
                      Entrar como {m.display_name.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="mt-3">
            <p className="text-sm text-mut">Você ainda não está em um espaço compartilhado.</p>
            <button onClick={() => void createCouple('Nosso espaço').then(() => toast('Espaço criado!'))} className={cn(btnVariant('primary'), 'mt-3')}>
              Criar espaço agora
            </button>
          </div>
        )}
      </Card>

      {/* Notificações */}
      <Card className="p-5 sm:p-6">
        <h3 className="flex items-center gap-2 font-bold text-white"><BellRing className="h-4.5 w-4.5 text-primary" /> Notificações</h3>
        <div className="mt-3 divide-y divide-line/60">
          <Toggle
            checked={prefs.in_app_enabled}
            onChange={(v) => void savePrefs({ ...prefs, in_app_enabled: v })}
            label="Dentro do aplicativo"
            description="Avisos na central de notificações do Together."
          />
          <Toggle
            checked={prefs.event_reminders}
            onChange={(v) => void savePrefs({ ...prefs, event_reminders: v })}
            label="Lembretes de eventos e datas"
            description="Compromissos próximos e datas especiais."
          />
          <Toggle
            checked={prefs.expense_alerts}
            onChange={(v) => void savePrefs({ ...prefs, expense_alerts: v })}
            label="Novas despesas"
            description="Quando seu parceiro lançar um gasto."
          />
          <Toggle
            checked={prefs.surprises}
            onChange={(v) => void savePrefs({ ...prefs, surprises: v })}
            label="Surpresas"
            description="Apenas o teaser — detalhes nunca são expostos."
          />
          <Toggle
            checked={prefs.push_enabled}
            onChange={(v) => void savePrefs({ ...prefs, push_enabled: v })}
            label="Push no navegador/celular (PWA)"
            description="Requer permissão do navegador e chave VAPID configurada."
          />
        </div>
        <button onClick={() => void enablePush()} disabled={pushBusy} className={cn(btnVariant('soft'), 'mt-3')}>
          {pushBusy && <Loader2 className="h-4 w-4 animate-spin" />} <BellRing className="h-4 w-4" /> Ativar push neste dispositivo
        </button>
        {mode === 'demo' && (
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Na demonstração, as notificações aparecem no sino do app. O push real exige Supabase + VAPID (ver README).
          </p>
        )}
      </Card>

      {/* Segurança */}
      <Card className="p-5 sm:p-6">
        <h3 className="flex items-center gap-2 font-bold text-white"><KeyRound className="h-4.5 w-4.5 text-primary" /> Segurança</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Nova senha">
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Mínimo 6 caracteres" className={inputCls} autoComplete="new-password" />
          </Field>
          <Field label="Confirmar nova senha">
            <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Repita a senha" className={inputCls} autoComplete="new-password" />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => void doChangePassword()} className={btnVariant('primary')}>Alterar senha</button>
          <button
            onClick={() => {
              if (user?.email) void resetPassword(user.email).then(() => toast('E-mail de redefinição enviado.', 'info')).catch((e: Error) => toast(e.message, 'error'))
            }}
            className={btnVariant('ghost')}
          >
            Enviar link de redefinição por e-mail
          </button>
        </div>
      </Card>

      {/* Dados */}
      <Card className="p-5 sm:p-6">
        <h3 className="font-bold text-white">Seus dados</h3>
        <p className="mt-1 text-sm leading-relaxed text-mut">
          Exporte uma cópia completa do espaço (JSON) quando quiser. Os detalhes ocultos de surpresas não entram
          na exportação compartilhada por segurança.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => void exportData()} disabled={exporting || !couple} className={btnVariant('soft')}>
            {exporting && <Loader2 className="h-4 w-4 animate-spin" />} <Download className="h-4 w-4" /> Exportar dados (JSON)
          </button>
          <button
            onClick={() => void signOut().then(() => navigate('/entrar'))}
            className={btnVariant('ghost')}
          >
            <LogOut className="h-4 w-4" /> Sair da conta
          </button>
        </div>

        <div className="mt-6 rounded-2xl border border-danger/30 bg-danger/[0.06] p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-red-200"><ShieldAlert className="h-4.5 w-4.5 text-danger" /> Zona de perigo</p>
          <p className="mt-1 text-sm leading-relaxed text-mut">
            Solicitar a exclusão da sua conta inicia o processo de remoção dos seus dados pessoais,
            conforme a LGPD. O espaço do casal e os registros compartilhados seguem as regras de retenção
            descritas na política do produto.
          </p>
          <button onClick={() => setConfirmDelete(true)} className={cn(btnVariant('danger'), 'mt-3')}>
            <Trash2 className="h-4 w-4" /> Solicitar exclusão da conta
          </button>
        </div>
      </Card>

      <p className="pb-2 text-center text-xs text-slate-600">
        Together • Planejem tudo. Vivam juntos. • pt-BR • BRL (R$)
      </p>

      <ConfirmDialog
        open={confirmDelete}
        title="Solicitar exclusão da conta"
        description="Sua conta será marcada para exclusão e seus dados pessoais serão removidos do servidor. Esta ação não pode ser desfeita depois do processamento."
        confirmLabel="Solicitar exclusão"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void doDeleteAccount()}
      />
    </div>
  )
}
