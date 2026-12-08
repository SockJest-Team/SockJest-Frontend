import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseEstaConfigurado = Boolean(url && anonKey);

export const supabase = createClient(
  url ?? "https://pendiente-configurar.supabase.co",
  anonKey ?? "anon-pendiente",
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: true,
    },
  },
);
