// Together — Edge Function: send-push
// Envia Web Push para os dispositivos de um usuário (tabela push_subscriptions).
//
// Variáveis de ambiente necessárias (Supabase → Settings → Edge Functions):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   (injetadas automaticamente)
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY       (par de chaves VAPID — ver README)
//
// Uso (do app, com o JWT do usuário — ou via cron com service_role):
//   POST /functions/v1/send-push
//   { "user_id": "<uuid do destinatário>", "title": "…", "body": "…", "url": "/financas" }

import { createClient } from 'npm:@supabase/supabase-js@2'
import webPush from 'npm:web-push@3'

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

  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!vapidPublic || !vapidPrivate) {
    return json({ error: 'VAPID não configurado no servidor.', configured: false }, 503)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (!supabaseUrl || !serviceKey) return json({ error: 'Supabase env não configurado.' }, 500)

  const apiKey = req.headers.get('apikey') ?? ''
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })

  // Autenticação: quem chama precisa ser um usuário válido (anon key + JWT)
  // ou a própria service role. Validamos o JWT quando presente.
  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace('Bearer ', '')
  if (token && token !== serviceKey) {
    const { data: userData, error } = await admin.auth.getUser(token)
    if (error || !userData.user) return json({ error: 'não autorizado' }, 401)
  }

  let payload: { user_id?: string; title?: string; body?: string; url?: string }
  try {
    payload = await req.json()
  } catch {
    return json({ error: 'JSON inválido' }, 400)
  }
  const { user_id, title, body, url } = payload
  if (!user_id || !title) return json({ error: 'user_id e title são obrigatórios' }, 400)

  // Respeita a preferência push_enabled do destinatário.
  const { data: prefs } = await admin
    .from('notification_preferences')
    .select('push_enabled')
    .eq('user_id', user_id)
    .maybeSingle()
  if (prefs && prefs.push_enabled === false) return json({ delivered: 0, skipped: 'push desativado' })

  const { data: subs, error } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, keys')
    .eq('user_id', user_id)
  if (error) return json({ error: error.message }, 500)
  if (!subs || subs.length === 0) return json({ delivered: 0, note: 'sem dispositivos registrados' })

  webPush.setVapidDetails(
    'mailto:suporte@together.app',
    vapidPublic,
    vapidPrivate
  )

  const message = JSON.stringify({ title, body: body ?? '', url: url ?? '/' })
  let delivered = 0
  const stale: string[] = []

  for (const sub of subs) {
    try {
      await webPush.sendNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        message
      )
      delivered++
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) stale.push(sub.id) // assinatura expirada
    }
  }

  if (stale.length > 0) {
    await admin.from('push_subscriptions').delete().in('id', stale)
  }

  return json({ delivered, cleaned: stale.length })
})
