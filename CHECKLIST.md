# Together — Checklist de implementação

Legenda: ✅ concluído · 🧪 testado (unitário) · 🔌 depende de credenciais suas (Supabase/VAPID/Resend) para valer em produção · ⏳ pendente (infra externa)

## Etapas do PROMPT MESTRE

| Etapa | Escopo | Estado |
|---|---|---|
| 1 | Estrutura e identidade visual Dark Premium (paleta #080B12/#3985F5, glass moderado, responsivo) | ✅ |
| 2 | Autenticação e banco de dados (schema completo + RLS + Storage + Realtime) | ✅ |
| 3 | Espaço compartilhado (criar, convite por código/link, limite de 2) | ✅ |
| 4 | Dashboard e calendário (mês/semana/lista, recorrência, CRUD) | ✅ 🧪 |
| 5 | Viagens e passeios (detalhes, atividades, checklist, mapa) | ✅ |
| 6 | Financeiro (3 divisões, saldos, acertos, categorias; centavos inteiros) | ✅ 🧪 |
| 7 | Mapas e previsão do tempo (integrações reais sem chave) | ✅ |
| 8 | Lista de desejos e datas especiais (conversão p/ passeio e viagem, countdowns) | ✅ 🧪 |
| 9 | Modo surpresa (teaser + detalhes protegidos por RLS) | ✅ 🧪 (regra) · 🔌 (RLS no seu projeto) |
| 10 | Memórias e linha do tempo (fotos, comentários, filtros) | ✅ |
| 11 | Notificações in-app + preferências + Web Push | ✅ in-app · 🔌 push (VAPID) |
| 12 | Testes, segurança e publicação (Vercel/PWA/Capacitor prontos) | ✅ base · ⏳ deploy (requer suas contas) |

## Funcionalidades por seção

- **Auth:** cadastro/login/recuperação/logout ✅ · perfil ✅ · troca de senha ✅ · exclusão de conta (solicitação LGPD) ✅
- **Espaço:** criação ✅ · convite código/link/e-mail 🔌 · membros (máx. 2, permissões iguais) ✅
- **Dashboard:** saudação, próxima viagem (hero), contagem regressiva ao vivo, mini-calendário, resumo financeiro, atividade recente, atalhos, estados vazios ✅
- **Calendário:** mês/semana/dia(lista) ✅ · categorias/cores/status ✅ · recorrência (semanal/mensal/anual) ✅ 🧪 · lembretes (campo + notificações) ✅
- **Viagens/Passeios:** CRUD completo ✅ · atividades por horário ✅ · checklist ✅ · despesas vinculadas ✅ · mapa/rotas ✅ · fotos (upload) ✅ 🔌
- **Financeiro:** orçamentos ✅ · 3 modelos de divisão ✅ 🧪 · acerto automático ✅ 🧪 · categorias ✅ · comprovantes ✅ 🔌
- **Mapas/Destinos:** busca Nominatim ✅ · favoritos ✅ · rotas externas ✅
- **Clima:** Open-Meteo ao vivo (cidade + data do plano, limites honestos) ✅
- **Desejos:** CRUD ✅ · prioridade/custo/link ✅ · virar passeio/viagem ✅
- **Surpresa:** teaser público + oculto protegido (RLS) ✅ 🧪 · revelação por data ✅
- **Datas especiais:** anuais com countdown ✅ 🧪
- **Memórias:** galeria + timeline ✅ · comentários ✅ · upload validado ✅ 🔌
- **Notificações:** central in-app ✅ · preferências ✅ · push 🔌 (VAPID)
- **Configurações:** perfil/foto ✅ · espaço/convites ✅ · notificações ✅ · segurança ✅ · exportação JSON ✅
- **PWA:** manifest + service worker ✅ · **Capacitor:** config pronta ✅ (`capacitor.config.ts`)

## Testes executados

```
npm test   →  36 testes ✅
  finance.test.ts   (12) divisão igualitária/personalizada/quem-pagou, saldos, acertos, pendentes
  format.test.ts    (11) BRL em centavos, countdowns, datas anuais
  calendar.test.ts  (8)  recorrência semanal/mensal/anual, cancelados, grade mensal
  surprise.test.ts  (5)  visibilidade por criador/parceiro/antes/depois da revelação
```

☐ Pendente (requer Supabase provisionado): suíte de integração RLS com dois casais (usuário externo não acessa dados alheios; parceiro não lê `surprise_details` antes da revelação; upload no Storage; sincronização Realtime entre dois dispositivos).

## Para ativar em produção (5 min)

1. Criar projeto Supabase e rodar `supabase/migrations/0001_together_schema.sql` no SQL Editor.
2. Copiar `.env.example` → `.env.local` com URL + anon key.
3. `npm run dev` — cadastrar, criar espaço, convidar o parceiro.
4. (Opcional) Deploy das Edge Functions `send-push`/`invite-email` + VAPID/Resend.
5. (Opcional) Deploy na Vercel e `npx cap add android/ios`.

> Sem o passo 1–2, o app abre em **modo demonstração** (memória, dados do casal de exemplo), ideal para avaliar UX e o Modo Surpresa alternando de usuário em Configurações.
