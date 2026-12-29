// Together — Edge Function: invite-email
// Envia o código de convite do casal por e-mail (Resend).
//
// Variáveis de ambiente necessárias:
//   RESEND_API_KEY     (obrigatória para enviar de verdade)
//   INVITE_FROM_EMAIL  (ex.: "Together <convites@seudominio.com>", padrão: onboarding@resend.dev)
//   APP_URL            (URL pública do app; padrão: https://together.app)
//
// Se RESEND_API_KEY não estiver configurada, a função responde
// { configured: false } e o app continua funcionando com o código
// de convite exibido na tela (copiar/enviar manualmente).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  let payload: { email?: string; code?: string; couple_name?: string }
  try {
    payload = await req.json()
  } catch {
    return json({ error: 'JSON inválido' }, 400)
  }
  const { email, code, couple_name } = payload
  if (!email || !code) return json({ error: 'email e code são obrigatórios' }, 400)

  const apiKey = Deno.env.get('RESEND_API_KEY')
  if (!apiKey) return json({ configured: false, note: 'RESEND_API_KEY não configurada' }, 200)

  const from = Deno.env.get('INVITE_FROM_EMAIL') ?? 'Together <onboarding@resend.dev>'
  const appUrl = Deno.env.get('APP_URL') ?? 'https://together.app'
  const link = `${appUrl.replace(/\/$/, '')}/entrar?convite=${encodeURIComponent(code)}`

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Você foi convidado(a) para o Together 💛',
      html: `
        <div style="font-family:Inter,system-ui,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#080B12;color:#F8FAFC;border-radius:16px">
          <h1 style="font-size:22px;margin:0 0 8px">Together</h1>
          <p style="color:#94A3B8;font-size:14px;line-height:1.6;margin:0 0 16px">
            <strong style="color:#F8FAFC">${couple_name ?? 'Seu parceiro(a)'}</strong> convidou você para o
            espaço compartilhado do casal: viagens, passeios, finanças e memórias em um só lugar.
          </p>
          <p style="font-size:13px;color:#94A3B8;margin:0 0 6px">Seu código de convite (válido por 7 dias):</p>
          <p style="font-size:28px;letter-spacing:8px;font-weight:800;margin:0 0 20px;color:#fff">${code}</p>
          <a href="${link}" style="display:inline-block;background:#3985F5;color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:12px">
            Aceitar convite
          </a>
          <p style="color:#64748B;font-size:12px;margin-top:20px">Planejem tudo. Vivam juntos.</p>
        </div>
      `,
    }),
  })

  if (!res.ok) {
    const text = await res.text()
    return json({ error: `Resend recusou o envio: ${text.slice(0, 200)}` }, 502)
  }
  return json({ configured: true, sent: true })
})
