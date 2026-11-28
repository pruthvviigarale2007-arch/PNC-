import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { localDb } from "@/lib/localDb";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes("your-project-ref") &&
    !supabaseAnonKey.includes("your-supabase-anon-key")
);

export const isLocalMode = !isSupabaseConfigured;

// When Supabase .env keys are present, use the live Supabase cloud client;
// otherwise, automatically use the persistent localStorage-backed engine so the
// entire application runs standalone without requiring any external setup.
export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : (localDb as unknown as SupabaseClient);
