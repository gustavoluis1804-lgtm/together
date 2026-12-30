# Together — Planejem tudo. Vivam juntos. 💙

App privado para casais: viagens, passeios, calendário, finanças compartilhadas, destinos, clima, lista de desejos, modo surpresa, memórias e notificações — tudo sincronizado em tempo real para as duas pessoas.

**Stack:** React + TypeScript + Vite + Tailwind CSS v4 + Framer Motion + Lucide · Supabase (PostgreSQL, Auth, RLS, Realtime, Storage, Edge Functions) · Leaflet/OpenStreetMap · Open-Meteo (clima, sem chave) · PWA + Capacitor (mobile).

---

## ⚠️ Modos de execução

| Modo | Quando | Dados |
|---|---|---|
| **Demonstração** | Sem `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` | Apenas em memória (nada é salvo no navegador). Login rápido: **Entrar como Ana/Gustavo** ou `ana@together.app / demo1234`. Serve para avaliar a experiência e testar o Modo Surpresa trocando de usuário. |
| **Produção** | Com as variáveis do seu Supabase | PostgreSQL real com RLS, Auth, Realtime e Storage. |

> A arquitetura usa um adaptador único (`src/lib/store.ts`): a mesma interface fala com o Supabase real ou com a memória da demonstração. Ao plugar o Supabase, tudo passa a persistir e sincronizar sem mudar nenhuma tela.

---

## 1) Criar o projeto Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Vá em **SQL Editor → New query**, cole o conteúdo de [`supabase/migrations/0001_together_schema.sql`](supabase/migrations/0001_together_schema.sql) e **Run**. Isso cria todas as tabelas, índices, RLS, funções, bucket `photos` e habilita o Realtime.
   - Alternativa via CLI: `supabase link --project-ref <ref>` + `supabase db push`.
3. Em **Authentication → Providers → Email**: mantenha habilitado. Para testes sem confirmação de e-mail, desmarque temporariamente *"Confirm email"* (em produção, deixe ligado).
4. Copie **Project URL** e **anon key** em **Settings → API**.

## 2) Variáveis de ambiente

```bash
cp .env.example .env.local
```

```dotenv
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua-anon-public-key
# Opcional (push): chave pública VAPID — ver seção 6
VITE_VAPID_PUBLIC_KEY=
```

> 🔐 Nunca use a chave `service_role` no frontend. Só a `anon` — a segurança vem do RLS.

## 3) Rodar localmente

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes (finanças, datas, recorrência, surpresa)
npm run build      # build de produção em dist/
```

**Fluxo de uso:** cadastre-se → crie seu espaço (ou aceite um convite) → em **Configurações** gere o código de convite de 6 letras → seu parceiro(a) cria a conta e aceita o código. Cada espaço tem exatamente 2 integrantes (limite garantido no banco por trigger).

## 4) Publicar na Vercel

1. Importe o repositório na Vercel (Framework: Vite, preset automático).
2. Adicione as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` em **Settings → Environment Variables**.
3. Deploy. O `vercel.json` já inclui o rewrite de SPA (rotas profundas funcionam).
4. No Supabase (**Authentication → URL Configuration**), adicione a URL da Vercel em *Site URL* / *Redirect URLs*.

## 5) E-mail de convites (opcional)

A Edge Function `invite-email` envia o código por e-mail via [Resend](https://resend.com):

```bash
npm install -g supabase   # ou use o dashboard
supabase functions deploy invite-email
supabase secrets set RESEND_API_KEY=re_xxx INVITE_FROM_EMAIL="Together <convites@seudominio.com>" APP_URL=https://seu-app.vercel.app
```

Sem isso, o app funciona normalmente: o código aparece na tela para copiar/compartilhar.

## 6) Web Push (opcional)

1. Gere um par de chaves VAPID: `npx web-push generate-vapid-keys`
2. `VITE_VAPID_PUBLIC_KEY` no `.env.local` (frontend) e segredos na Edge Function:
   `supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=...`
3. `supabase functions deploy send-push`
4. No app: **Configurações → Ativar push neste dispositivo**.

## 7) Mobile (Android/iOS) com Capacitor

```bash
npm install @capacitor/core @capacitor/cli
npm run build
npx cap add android   # e/ou ios
npx cap sync
npx cap open android
```

O PWA (`manifest.webmanifest` + `public/sw.js`) já permite instalar o app pelo navegador.

## 8) Gerar APK pelo GitHub Actions

O workflow **Build Android APK** pode ser executado em **Actions → Run workflow**.
Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` em **Settings → Secrets and
variables → Actions → Repository variables** ou **Repository secrets**; o workflow
falha se essas variáveis estiverem ausentes, para evitar gerar por engano um APK em
modo de demonstração. São valores públicos de cliente; mantenha RLS ativa e nunca
use a chave `service_role`.
Ele compila o app web, sincroniza o Capacitor e publica `app-debug.apk` como artefato
`together-debug-apk` por 7 dias. Nunca configure `service_role` ou chaves privadas
nos Secrets do frontend.

## 9) Mapas e clima (sem chaves)

- **Mapas:** Leaflet + OpenStreetMap; busca de endereços via Nominatim; rotas externas pelo Google Maps.
- **Clima:** Open-Meteo (previsão ao vivo, até 16 dias). Previsões além do limite são exibidas como *indisponíveis*, nunca inventadas.

---

## Estrutura do projeto

```
together/
├── src/
│   ├── lib/            # tipos, formatação pt-BR/BRL, motor financeiro, calendário,
│   │                   # store (Supabase/demo), serviços externos (clima/mapas)
│   ├── contexts/       # sessão, espaço do casal, toasts, hook useTable (Realtime)
│   ├── components/     # Layout (sidebar/bottom nav), UI, formulários, mapa, clima
│   └── pages/          # Dashboard, Calendário, Viagens, Passeios, Finanças, Destinos,
│                       # Clima, Desejos, Datas especiais, Surpresas, Memórias,
│                       # Notificações, Configurações, Auth, Onboarding
├── supabase/
│   ├── migrations/     # schema + RLS + Storage + Realtime (0001)
│   └── functions/      # send-push · invite-email
├── public/             # manifest PWA, sw.js, ícone
└── .env.example
```

## Segurança (resumo)

- **RLS em todas as tabelas.** Usuários só acessam linhas dos espaços em que são membros (`couple_members`), validado por funções `SECURITY DEFINER` — não confiamos na interface.
- **Modo Surpresa:** `surprise_details` só é legível pelo criador, ou por qualquer membro **após** `reveal_at`. Antes disso, a linha nem é retornada ao parceiro (RLS + filtro na camada de dados).
- **Limite de 2 membros** por espaço: trigger no banco + validação em `accept_invitation()`.
- **Dinheiro em centavos inteiros** (`bigint`), divisão igualitária/personalizada/quem-pagou com soma exata.
- **Storage:** bucket privado por lógica de caminho `couple_id/user_id/...` com políticas RLS; upload validado (JPG/PNG/WebP, ≤ 8 MB).
- Exclusão de conta (LGPD): `request_account_deletion()` registra a solicitação para processamento.

## Testes

```bash
npm test
```

Cobrem: divisão financeira (3 modelos, saldos, acertos, pendentes fora do cálculo), formatação BRL/datas, contagens regressivas, recorrência de eventos e a regra de visibilidade do Modo Surpresa. A suíte completa de integração (RLS entre casais) roda contra o seu projeto Supabase usando dois usuários de teste — ver `CHECKLIST.md`.
