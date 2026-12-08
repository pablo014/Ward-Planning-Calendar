// Supabase Edge Function: invite-user
//
// Called by the app when a leader or admin invites someone by email.
//   1. Runs create_invitation() AS THE CALLER, so the database checks who may invite whom.
//   2. If the person has no account yet, sends Supabase's invite email (needs the service key,
//      which is why this can't run in the browser).
//
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided
// automatically. Add one yourself:  SITE_URL = https://pablo014.github.io/Ward-Planning-Calendar/

import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const { email, kind, id } = await req.json()
    if (typeof email !== 'string' || typeof kind !== 'string' || typeof id !== 'string') {
      return json({ error: 'email, kind, and id are required' }, 400)
    }

    const url = Deno.env.get('SUPABASE_URL')!
    const siteUrl = Deno.env.get('SITE_URL')
    if (!siteUrl) return json({ error: 'The SITE_URL secret is not set on this function' }, 500)

    // As the caller: the database decides whether they may invite into this unit.
    const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data, error } = await asCaller.rpc('create_invitation', { _email: email, _kind: kind, _id: id })
    if (error) return json({ error: error.message }, 400)

    if (data.status === 'added') return json({ status: 'added', email: data.email })

    // New person: send the invite email.
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(data.email, {
      redirectTo: siteUrl,
    })
    if (inviteError) {
      // Don't leave a pending invitation behind for an email that never went out.
      if (data.created) await admin.from('invitations').delete().eq('id', data.invitation_id)
      return json({ error: inviteError.message }, 400)
    }
    return json({ status: 'invited', email: data.email })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Something went wrong' }, 500)
  }
})
