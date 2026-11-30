import { getCloudflareContext } from '@opennextjs/cloudflare'
import { createClient } from '@supabase/supabase-js'

/** Server-only Supabase admin client. Never import this module into client components. */
export function createSupabaseAdminClient() {
  // OpenNext exposes Worker secrets through Cloudflare's request bindings.
  const context = getCloudflareContext()
  const env = context.env as unknown as Record<string, string | undefined>
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceRoleKey) {
    throw new Error('Supabase admin runtime binding is missing')
  }

  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
