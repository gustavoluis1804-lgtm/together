import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Heart, Loader2, LogOut, MailPlus, TicketCheck } from 'lucide-react'
import { useApp } from '../contexts/AppContext'
import { Field, btnVariant, inputCls } from '../components/ui'
import { Logo } from '../components/Layout'
import { cn } from '../lib/cn'

export default function OnboardingPage() {
  const { user, createCouple, acceptInvitation, signOut, toast } = useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [spaceName, setSpaceName] = useState('')
  const [code, setCode] = useState(() => (searchParams.get('convite') ?? '').toUpperCase())
  const [busy, setBusy] = useState<'create' | 'accept' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submitCreate = async (e: FormEvent) => {
    e.preventDefault()
    setBusy('create'); setError(null)
    try {
      const first = user?.display_name.split(' ')[0] ?? 'eu'
      await createCouple(spaceName.trim() || `${first} & meu amor`)
      toast('Espaço criado! Agora convide seu parceiro(a) para entrar.')
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar o espaço.')
    } finally {
      setBusy(null)
    }
  }

  const submitAccept = async (e: FormEvent) => {
    e.preventDefault()
    setBusy('accept'); setError(null)
    try {
      await acceptInvitation(code)
      toast('Convite aceito. Bem-vindos ao espaço de vocês!')
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      <img
        src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=2000&auto=format&fit=crop"
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-35"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#080B12]/75 via-[#080B12]/88 to-[#080B12]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center px-4 py-10">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-8 flex flex-col items-center text-center">
            <Logo compact />
            <h1 className="mt-4 text-2xl font-extrabold text-white sm:text-3xl">
              Olá, {user?.display_name.split(' ')[0]}! Falta um passo.
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-300">
              O Together é um espaço para duas pessoas. Crie o de vocês e convide seu parceiro(a),
              ou aceite um convite com o código de 6 letras que ele(a) te enviou.
            </p>
          </div>

          {error && (
            <p className="mx-auto mb-4 max-w-lg rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-center text-sm text-red-200">
              {error}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <form onSubmit={submitCreate} className="glass rounded-3xl border border-line p-6">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30">
                <Heart className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-white">Criar nosso espaço</h2>
              <p className="mt-1 text-sm text-mut">Você será o primeiro integrante. Depois, gere o convite em Configurações.</p>
              <div className="mt-4">
                <Field label="Nome do espaço">
                  <input
                    value={spaceName}
                    onChange={(e) => setSpaceName(e.target.value)}
                    placeholder="Ex.: Ana & Gustavo"
                    className={inputCls}
                  />
                </Field>
              </div>
              <button type="submit" disabled={busy !== null} className={cn(btnVariant('primary'), 'mt-5 w-full')}>
                {busy === 'create' && <Loader2 className="h-4 w-4 animate-spin" />}
                Criar espaço
              </button>
            </form>

            <form onSubmit={submitAccept} className="glass rounded-3xl border border-line p-6">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-warning/15 text-warning ring-1 ring-warning/30">
                <TicketCheck className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-white">Aceitar um convite</h2>
              <p className="mt-1 text-sm text-mut">Digite o código de 6 letras enviado pelo seu parceiro(a).</p>
              <div className="mt-4">
                <Field label="Código do convite">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="XXXXXX"
                    maxLength={6}
                    className={cn(inputCls, 'text-center text-lg font-bold tracking-[0.3em] uppercase')}
                  />
                </Field>
              </div>
              <button type="submit" disabled={busy !== null || code.trim().length < 6} className={cn(btnVariant('soft'), 'mt-5 w-full')}>
                {busy === 'accept' && <Loader2 className="h-4 w-4 animate-spin" />}
                <MailPlus className="h-4 w-4" /> Entrar no espaço
              </button>
            </form>
          </div>

          <button
            onClick={() => void signOut()}
            className="mx-auto mt-6 flex items-center gap-2 text-sm font-medium text-mut transition hover:text-white"
          >
            <LogOut className="h-4 w-4" /> Sair e entrar com outra conta
          </button>
        </motion.div>
      </div>
    </div>
  )
}
