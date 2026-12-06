import { createClient, SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// Check if credentials are placeholder or missing
const isPlaceholder = !supabaseUrl ||
  !supabaseAnonKey ||
  supabaseUrl.includes('your-project') ||
  supabaseAnonKey.includes('your-anon-key') ||
  supabaseUrl.includes('your_supabase')

if (isPlaceholder) {
  console.warn('Supabase credentials not configured. Running in development mode with local storage.')
}

export const isDevelopmentMode = isPlaceholder

// Only construct a real client when credentials exist · createClient throws
// on empty strings, which would crash demo mode.
export const supabase: SupabaseClient = isPlaceholder
  ? ({} as SupabaseClient)
  : createClient(supabaseUrl!, supabaseAnonKey!)
