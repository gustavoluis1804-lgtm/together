import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell, CalendarDays, CloudSun, Gift, Heart, Home, Image as ImageIcon,
  LayoutGrid, ListTodo, LogOut, MapPin, Plane, Settings, Sparkles, Wallet,
  Footprints, X,
} from 'lucide-react'
import { useApp, useTable } from '../contexts/AppContext'
import { Avatar } from './ui'
import { cn } from '../lib/cn'

const NAV = [
  { to: '/', label: 'Início', icon: Home, end: true },
  { to: '/calendario', label: 'Calendário', icon: CalendarDays },
  { to: '/viagens', label: 'Viagens', icon: Plane },
  { to: '/passeios', label: 'Passeios', icon: Footprints },
  { to: '/financas', label: 'Finanças', icon: Wallet },
  { to: '/destinos', label: 'Destinos', icon: MapPin },
  { to: '/clima', label: 'Clima', icon: CloudSun },
  { to: '/desejos', label: 'Lista de desejos', icon: ListTodo },
  { to: '/datas-especiais', label: 'Datas especiais', icon: Gift },
  { to: '/surpresas', label: 'Modo surpresa', icon: Sparkles },
  { to: '/memorias', label: 'Memórias', icon: ImageIcon },
  { to: '/notificacoes', label: 'Notificações', icon: Bell },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
]

/** Itens fixos da dock mobile (o restante fica no menu “Mais”). */
const DOCK_NAV = [
  { to: '/', label: 'Início', icon: Home, end: true },
  { to: '/calendario', label: 'Calendário', icon: CalendarDays },
  { to: '/viagens', label: 'Viagens', icon: Plane },
  { to: '/desejos', label: 'Desejos', icon: Heart },
]

const EXTRA_PATHS = NAV.filter((n) => !DOCK_NAV.some((d) => d.to === n.to)).map((n) => n.to)

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
        <span className="absolute left-0 h-7 w-7 rounded-full border-[3px] border-accent" />
        <span className="absolute right-0 h-7 w-7 rounded-full border-[3px] border-white/85" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <p className="text-lg font-extrabold tracking-tight text-white">Together</p>
          <p className="text-[11px] font-medium text-slate-400">Planejem tudo. Vivam juntos.</p>
        </div>
      )}
    </div>
  )
}

export default function Layout() {
  const { user, partner, couple, signOut, mode } = useApp()
  const navigate = useNavigate()
  const { rows: notifs } = useTable('notifications', user ? { user_id: user.id } : undefined)
  const unread = notifs.filter((n) => !n.is_read).length
  const [moreOpen, setMoreOpen] = useState(false)

  const handleOut = async () => {
    await signOut()
    navigate('/entrar')
  }

  const dockItemCls = (isActive: boolean) =>
    cn(
      'flex h-12 w-12 items-center justify-center rounded-full transition-all active:scale-95',
      isActive
        ? 'bg-gradient-to-br from-accent to-accentsoft text-[#06101f] shadow-[0_10px_26px_rgba(169,199,255,0.35)]'
        : 'bg-white/[0.065] text-white ring-1 ring-white/[0.08] hover:bg-white/[0.12]'
    )

  return (
    <div className="min-h-screen">
      {/* Sidebar desktop — painel flutuante de vidro */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[288px] p-4 lg:block">
        <div className="flex h-full flex-col rounded-[32px] border border-white/[0.08] bg-black/55 shadow-[0_24px_70px_rgba(0,0,0,0.45)] backdrop-blur-2xl">
          <div className="px-5 pb-2 pt-6">
            <Logo />
          </div>

          {couple && (
            <div className="mx-4 mt-4 rounded-[24px] border border-white/[0.08] bg-white/[0.045] p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Nosso espaço</p>
              <p className="mt-0.5 truncate text-sm font-extrabold text-white">{couple.name}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <div className="flex -space-x-2">
                  {user && <Avatar src={user.avatar_url} name={user.display_name} size={28} />}
                  {partner && <Avatar src={partner.avatar_url} name={partner.display_name} size={28} />}
                </div>
                <p className="truncate text-xs text-slate-400">
                  {user?.display_name.split(' ')[0]}
                  {partner ? ` & ${partner.display_name.split(' ')[0]}` : ' (aguardando parceiro)'}
                </p>
              </div>
            </div>
          )}

          <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-semibold transition-all active:scale-[0.99]',
                    isActive
                      ? 'bg-gradient-to-r from-accent to-accentsoft text-[#06101f] shadow-[0_10px_26px_rgba(169,199,255,0.25)]'
                      : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                  )
                }
              >
                <item.icon className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.to === '/notificacoes' && unread > 0 && (
                  <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-[#06101f]">
                    {unread}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="p-4 pt-2">
            <div className="flex items-center gap-3 rounded-full border border-white/[0.08] bg-white/[0.04] py-1.5 pl-1.5 pr-2">
              <Avatar src={user?.avatar_url} name={user?.display_name ?? '?'} size={38} />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-bold text-white">{user?.display_name}</p>
                <p className="truncate text-xs text-slate-500">{user?.email}</p>
              </div>
              <button
                onClick={handleOut}
                className="glass-pill flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/20 hover:text-white"
                title="Sair"
                aria-label="Sair da conta"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Topbar mobile/tablet — translúcida, sobre o fundo */}
      <header className="sticky top-0 z-40 bg-gradient-to-b from-black/85 via-black/55 to-transparent backdrop-blur-xl lg:hidden">
        <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
          <Logo />
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/notificacoes')}
              className="glass-pill relative flex h-11 w-11 items-center justify-center rounded-full text-white transition hover:bg-white/20 active:scale-95"
              aria-label="Notificações"
            >
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-extrabold text-[#06101f] ring-2 ring-black">
                  {unread}
                </span>
              )}
            </button>
            <button
              onClick={() => navigate('/configuracoes')}
              aria-label="Perfil e configurações"
              className="rounded-full ring-2 ring-white/15 transition active:scale-95"
            >
              <Avatar src={user?.avatar_url} name={user?.display_name ?? '?'} size={40} />
            </button>
          </div>
        </div>
        {mode === 'demo' && (
          <p className="mx-4 mb-2.5 rounded-full bg-accent/15 px-3.5 py-1.5 text-center text-[11px] font-semibold text-accentsoft ring-1 ring-accent/25">
            Modo demonstração — dados só nesta sessão. Configure o Supabase para persistir.
          </p>
        )}
      </header>

      {/* Conteúdo */}
      <main className="pb-32 lg:pb-12 lg:pl-[288px]">
        <div className="mx-auto w-full max-w-7xl px-4 pb-4 pt-2 sm:px-6 lg:px-8 lg:pt-8">
          <Outlet />
        </div>
      </main>

      {/* Dock inferior flutuante (mobile) — referência */}
      <nav
        aria-label="Navegação principal"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <div className="glass pointer-events-auto mx-auto flex max-w-[430px] items-center justify-between rounded-full border border-white/10 bg-black/70 p-2 shadow-[0_24px_60px_rgba(0,0,0,0.65)] backdrop-blur-2xl">
          {DOCK_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              aria-label={item.label}
              title={item.label}
              className={({ isActive }) => dockItemCls(isActive)}
            >
              <item.icon className="h-[22px] w-[22px]" />
            </NavLink>
          ))}
          <button
            onClick={() => setMoreOpen(true)}
            aria-label="Mais opções"
            title="Mais"
            className={dockItemCls(EXTRA_PATHS.some((p) => p !== '/' && location.pathname.startsWith(p)))}
          >
            <LayoutGrid className="h-[22px] w-[22px]" />
          </button>
        </div>
      </nav>

      {/* Menu “Mais” — bottom sheet com todas as seções */}
      <AnimatePresence>
        {moreOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 backdrop-blur-sm lg:hidden"
            onClick={() => setMoreOpen(false)}
          >
            <motion.div
              initial={{ y: 48, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 32, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[86vh] w-full overflow-y-auto rounded-t-[32px] border border-white/10 bg-[#0c0e12]/97 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-extrabold text-white">Explorar o Together</h3>
                <button
                  onClick={() => setMoreOpen(false)}
                  className="glass-pill flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/20 active:scale-95"
                  aria-label="Fechar menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {NAV.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex flex-col items-center gap-2 rounded-[24px] p-3.5 text-center text-[11px] font-bold leading-tight transition active:scale-[0.97]',
                        isActive
                          ? 'bg-gradient-to-br from-accent to-accentsoft text-[#06101f]'
                          : 'bg-white/[0.05] text-slate-300 ring-1 ring-white/[0.07] hover:bg-white/[0.09] hover:text-white'
                      )
                    }
                  >
                    <item.icon className="h-5 w-5" />
                    {item.label}
                  </NavLink>
                ))}
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-full border border-white/[0.08] bg-white/[0.04] py-1.5 pl-1.5 pr-2">
                <Avatar src={user?.avatar_url} name={user?.display_name ?? '?'} size={38} />
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="truncate text-sm font-bold text-white">{user?.display_name}</p>
                  <p className="truncate text-xs text-slate-500">{user?.email}</p>
                </div>
                <button
                  onClick={() => void handleOut()}
                  className="glass-pill flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-200 transition hover:bg-white/20 active:scale-95"
                  aria-label="Sair da conta"
                >
                  <LogOut className="h-4.5 w-4.5" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Aviso demo no desktop */}
      {mode === 'demo' && (
        <div className="fixed bottom-5 right-5 z-30 hidden max-w-xs items-start gap-2.5 rounded-[24px] border border-accent/25 bg-black/65 px-4 py-3 shadow-2xl backdrop-blur-xl lg:flex">
          <Heart className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p className="text-xs leading-relaxed text-slate-300">
            <span className="font-bold text-white">Demonstração.</span> Conecte seu Supabase (ver README)
            para ativar persistência, login real e sincronização.
          </p>
        </div>
      )}
    </div>
  )
}
