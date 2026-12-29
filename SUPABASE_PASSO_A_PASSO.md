# Together no Supabase — passo a passo (~10 min)

O app já está programado para o Supabase real. Falta apenas criar o seu
projeto e colar 2 informações aqui no chat — eu configuro e testo o resto.

> 🔒 **Segurança:** a *anon key* é pública e segura no frontend (quem protege
> os dados é o RLS). **Nunca** envie a chave `service_role`.

---

## Parte 1 — Criar o projeto (você, ~3 min)

1. Acesse [supabase.com](https://supabase.com) → **Start your project**
   (login com GitHub ou Google).
2. **New project**:
   - Nome: `Together`
   - Região: **South America (São Paulo)**
   - Senha do banco: crie uma forte e guarde no gerenciador de senhas
     (não precisa me enviar).
3. Aguarde a criação terminar (~1–2 min, status verde).

## Parte 2 — Criar as tabelas (SQL, ~2 min)

1. No painel do projeto: **SQL Editor → New query**.
2. Abra o arquivo `supabase/migrations/0001_together_schema.sql` deste
   projeto, selecione tudo (**Ctrl+A**) e copie.
3. Cole no editor e clique **Run**.
   - ✅ Certo: *"Success. No rows returned"*
   - ❌ Erro vermelho: copie a mensagem e me envie aqui.

Esse script cria: as 23 tabelas, as políticas de segurança (RLS) — incluindo
a proteção do **Modo Surpresa** no banco —, o bucket de fotos `photos`,
o Realtime e a função de convite do casal.

## Parte 3 — Ajustes de autenticação (~2 min)

1. **Authentication → Providers → Email**: desligue **Confirm email**
   (para o primeiro acesso entrar direto; você pode religar depois).
2. **Authentication → URL Configuration**:
   - **Site URL**: cole o endereço que está na barra do navegador agora
     (o endereço do preview do Together).
   - **Redirect URLs → Add URL**: o mesmo endereço com `/**` no final.
     Exemplo: `https://5173-seu-id.e2b.app/**`
   - Se não souber o endereço exato, me peça que eu passo o texto pronto.

## Parte 4 — Me enviar as chaves

1. **Settings → API** no painel do Supabase.
2. Copie e cole aqui no chat:
   - **Project URL** (`https://........supabase.co`)
   - **anon public key**

## Parte 5 — Eu finalizo (você não precisa mexer em código)

- Crio o `.env.local` com as suas chaves e reinicio o app em **modo real**
  (sem a tarja "Demonstração").
- Testo cadastro, login, criação do espaço e convite.

### Teste a dois (2 minutos)

1. Crie sua conta real no app → **Criar espaço** com o nome do casal.
2. **Configurações → Convidar parceiro(a)** → copie o código/link.
3. Abra o app em uma **janela anônima** com outro e-mail → cadastre →
   aceite o convite. Pronto: vocês dois conectados, dados salvos no Supabase.

---

## Opcional — depois que o núcleo estiver funcionando

| Recurso | O que é | Como ativar |
|---|---|---|
| Web Push | Notificações fora do app | Deploy da Edge Function `send-push` + chave VAPID (eu te guio) |
| E-mail de convite | `invite-email` via Resend | Deploy da função + chave Resend |
| Publicar na internet | Site aberto para qualquer pessoa | Vercel — `vercel.json` já está pronto (eu te guio) |

Documentação completa do projeto: `README.md`.
