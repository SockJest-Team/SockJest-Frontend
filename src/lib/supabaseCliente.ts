import { createClient } from "@supabase/supabase-js";

/**
 * Cliente de Supabase del NAVEGADOR — solo para el flujo social/OTP:
 *  - Login con Google  : supabase.auth.signInWithOAuth
 *  - Recuperación OTP  : supabase.auth.verifyOTP + updateUser
 *
 * Usa la llave ANON (pública por diseño) y la misma URL del proyecto que
 * ya usa el backend. Las llaves van en el .env.local del front:
 *   NEXT_PUBLIC_SUPABASE_URL=…
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY=…
 *
 * `persistSession: false` porque la sesión de la APP vive en el authStore
 * (zustand), no en el localStorage de supabase-js; solo necesitamos leer
 * la sesión que llega por el redirect OAuth (detectSessionInUrl).
 */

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
