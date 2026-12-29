import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell, CalendarDays, CheckCheck, Footprints, Gift, Plane, Receipt, Sparkles,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import { Card, EmptyState, SectionTitle, btnVariant } from '../components/ui'
import { timeAgo } from '../lib/format'
import { cn } from '../lib/cn'

const TYPE_META: Record<string, { icon: typeof Bell; cls: string }> = {
  event: { icon: CalendarDays, cls: 'bg-primary/15 text-primary' },
  expense: { icon: Receipt, cls: 'bg-success/15 text-success' },
  trip: { icon: Plane, cls: 'bg-sky-500/15 text-sky-300' },
  outing: { icon: Footprints, cls: 'bg-teal-500/15 text-teal-300' },
  surprise: { icon: Sparkles, cls: 'bg-violet-500/15 text-violet-300' },
  special_date: { icon: Gift, cls: 'bg-pink-500/15 text-pink-300' },
  invite: { icon: Bell, cls: 'bg-warning/15 text-warning' },
}

export default function NotificationsPage() {
  const { db, user, toast } = useApp()
  const navigate = useNavigate()
  const { rows: notifications, loading } = useTable('notifications', user ? { user_id: user.id } : undefined)
  const [busy, setBusy] = useState(false)

  const sorted = [...notifications].sort((a, b) => b.created_at.localeCompare(a.created_at))
  const unread = sorted.filter((n) => !n.is_read).length

  const markAll = async () => {
    setBusy(true)
    try {
      for (const n of sorted.filter((x) => !x.is_read)) {
        await db.update('notifications', n.id, { is_read: true })
      }
      toast('Todas as notificações marcadas como lidas.')
    } finally {
      setBusy(false)
    }
  }

  const open = async (n: (typeof sorted)[number]) => {
    if (!n.is_read) await db.update('notifications', n.id, { is_read: true })
    if (n.link) navigate(n.link)
  }

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Notificações"
        subtitle={unread > 0 ? `Vocês têm ${unread} ${unread === 1 ? 'notificação não lida' : 'notificações não lidas'}.` : 'Nenhuma pendência por aqui. 🎉'}
        action={
          unread > 0 ? (
            <button onClick={() => void markAll()} disabled={busy} className={btnVariant('soft')}>
              <CheckCheck className="h-4 w-4" /> Marcar todas como lidas
            </button>
          ) : undefined
        }
      />

      {loading ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-16 rounded-2xl" />)}</div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-7 w-7" />}
          title="Tudo quieto por aqui"
          description="Quando seu parceiro criar uma viagem, lançar uma despesa ou preparar uma surpresa, você verá aqui — e no celular, se ativar o push em Configurações."
        />
      ) : (
        <Card className="divide-y divide-line/70 p-0">
          {sorted.map((n) => {
            const meta = TYPE_META[n.type] ?? TYPE_META.invite
            const Icon = meta.icon
            return (
              <button
                key={n.id}
                onClick={() => void open(n)}
                className={cn('flex w-full items-start gap-3.5 px-4 py-3.5 text-left transition hover:bg-white/[0.03] sm:px-5', !n.is_read && 'bg-primary/[0.04]')}
              >
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl', meta.cls)}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold text-white">{n.title}</span>
                    {!n.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />}
                  </span>
                  {n.body && <span className="block truncate text-sm text-mut">{n.body}</span>}
                  <span className="text-xs text-slate-500">{timeAgo(n.created_at)}</span>
                </span>
              </button>
            )
          })}
        </Card>
      )}
    </div>
  )
}
