import { getSupabaseBrowserClient } from '~/utils/supabaseClient'

export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig()
  const auth = useAuthSession()

  const supabase = getSupabaseBrowserClient({
    supabaseUrl: String(config.public.supabaseUrl ?? ''),
    supabaseAnonKey: String(config.public.supabaseAnonKey ?? ''),
  })

  if (!supabase) return

  supabase.auth.onAuthStateChange((event, session) => {
    void auth.syncAuthStateChange(event, session)
  })

  void auth.hydrateSession()
})
