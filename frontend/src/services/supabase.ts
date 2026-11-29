/**
 * Supabase client. Only the public URL and publishable key ship in the bundle;
 * data is protected by RLS (see backend/supabase/migrations).
 *
 * When either variable is unset the app runs in local-only mode:
 * `supabase` is null and `isSupabaseConfigured` is false.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || undefined;
const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() || undefined;

export const isSupabaseConfigured = Boolean(url && publishableKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, publishableKey!, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'shizen-auth',
      },
    })
  : null;

/** Where email links (sign-up confirmation) return to: the app's auth page under the Vite base. */
export function authRedirectUrl(): string {
  return new URL(`${import.meta.env.BASE_URL}auth`, window.location.origin).toString();
}
