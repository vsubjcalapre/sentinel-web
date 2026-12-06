import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let cachedClient: SupabaseClient | null = null
let cachedKey = ''

export interface SupabaseClientConfig {
  supabaseUrl: string
  supabaseAnonKey: string
}

/**
 * Returns a browser-only Supabase Auth client configured for PKCE.
 * Returns null on SSR or when Supabase runtime config is not set.
 */
export function getSupabaseBrowserClient(config: SupabaseClientConfig): SupabaseClient | null {
  if (typeof window === 'undefined') return null

  const url = config.supabaseUrl.trim()
  const anonKey = config.supabaseAnonKey.trim()
  if (!url || !anonKey) return null

  const cacheKey = `${url}::${anonKey}`
  if (cachedClient && cachedKey === cacheKey) {
    return cachedClient
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  })
  cachedKey = cacheKey
  return cachedClient
}

export function resetSupabaseBrowserClientCache(): void {
  cachedClient = null
  cachedKey = ''
}
