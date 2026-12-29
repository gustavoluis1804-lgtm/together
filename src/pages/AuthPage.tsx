import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Heart, Loader2, Lock, Mail, Sparkles, User } from 'lucide-react'
import { useApp } from '../contexts/AppContext'
import { Field, btnVariant, inputCls } from '../components/ui'
import { Logo } from '../components/Layout'
import { cn } from '../lib/cn'

type Mode = 'login' | 'register' | 'forgot'

export default function AuthPage() {
  const { signIn, signUp, resetPassword, switchDemoUser, mode, toast } = useApp()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null); setInfo(null); setBusy(true)
    try {
      if (tab === 'login') {
        await signIn(email, password)
        navigate('/')
      } else if (tab === 'register') {
        if (password.length < 6) throw new Error('A senha precisa ter ao menos 6 caracteres.')
        await signUp(name, email, password)
        navigate('/')
      } else {
        await resetPassword(email)
        setInfo(
          mode === 'demo'
            ? 'Na demonstração, a senha padrão é demo1234. Em produção, você receberá um e-mail de redefinição.'
            : 'Se o e-mail existir, enviaremos um link para redefinir sua senha.'
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo deu errado. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  const demoLogin = async (profileId: string) => {
    setBusy(true); setError(null)
    try {
      await switchDemoUser(profileId)
      navigate('/')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      <img
        src="https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?q=80&w=2000&auto=format&fit=crop"
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-40"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#080B12]/70 via-[#080B12]/85 to-[#080B12]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
          <div className="mb-8 flex flex-col items-center text-center">
            <Logo compact />
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white">Together</h1>
            <p className="mt-1 text-sm text-slate-300">Planejem tudo. Vivam juntos.</p>
          </div>

          <div className="glass rounded-3xl border border-line p-6 shadow-2xl shadow-black/50">
            <div className="mb-6 grid grid-cols-3 rounded-2xl bg-surface2 p-1">
              {(['login', 'register', 'forgot'] as Mode[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => { setTab(t); setError(null); setInfo(null) }}
                  className={cn(
                    'rounded-xl py-2 text-sm font-semibold transition',
                    tab === t ? 'bg-primary text-white shadow' : 'text-mut hover:text-white'
                  )}
                >
                  {t === 'login' ? 'Entrar' : t === 'register' ? 'Criar conta' : 'Esqueci a senha'}
                </button>
              ))}
            </div>

            <form onSubmit={submit} className="space-y-4">
              {tab === 'register' && (
                <Field label="Seu nome">
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      required value={name} onChange={(e) => setName(e.target.value)}
                      placeholder="Ex.: Ana Clara" className={cn(inputCls, 'pl-10')}
                      autoComplete="name"
                    />
                  </div>
                </Field>
              )}

              <Field label="E-mail">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    required type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@email.com" className={cn(inputCls, 'pl-10')}
                    autoComplete="email"
                  />
                </div>
              </Field>

              {tab !== 'forgot' && (
                <Field label="Senha">
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      required type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••" className={cn(inputCls, 'pl-10')}
                      autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                    />
                  </div>
                </Field>
              )}

              {error && (
                <p className="rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-red-200">{error}</p>
              )}
              {info && (
                <p className="rounded-xl border border-success/40 bg-success/10 px-3.5 py-2.5 text-sm text-emerald-100">{info}</p>
              )}

              <button type="submit" disabled={busy} className={cn(btnVariant('primary'), 'w-full py-3')}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {tab === 'login' ? 'Entrar no nosso espaço' : tab === 'register' ? 'Criar minha conta' : 'Enviar link de redefinição'}
              </button>
            </form>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-mut">
              <Heart className="h-3.5 w-3.5 text-primary" />
              Um espaço privado, pensado para duas pessoas.
            </p>
          </div>

          {mode === 'demo' && (
            <div className="mt-4 rounded-3xl border border-primary/30 bg-surface/80 p-5 backdrop-blur">
              <p className="flex items-center gap-2 text-sm font-bold text-white">
                <Sparkles className="h-4 w-4 text-primary" /> Explorar a demonstração
              </p>
              <p className="mt-1 text-xs leading-relaxed text-mut">
                Sem Supabase configurado, o app roda em modo demonstração (memória). Entre como um dos
                parceiros do casal de exemplo — troque de usuário para ver o Modo Surpresa protegendo os dados.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => void demoLogin('user-ana')} disabled={busy} className={btnVariant('soft')}>
                  Entrar como Ana
                </button>
                <button onClick={() => void demoLogin('user-gustavo')} disabled={busy} className={btnVariant('soft')}>
                  Entrar como Gustavo
                </button>
              </div>
              <p className="mt-2.5 text-center text-[11px] text-slate-500">
                ou use ana@together.app / demo1234
                <button
                  type="button"
                  className="ml-2 font-semibold text-primary hover:underline"
                  onClick={() => toast('Dica: use o botão “Entrar como Ana” acima — é o mesmo acesso.', 'info')}
                >
                  por que isso?
                </button>
              </p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  )
}
