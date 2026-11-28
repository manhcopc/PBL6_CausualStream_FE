import { createClient } from '@supabase/supabase-js';

export const authEnabled = import.meta.env.VITE_AUTH_MODE !== 'disabled';
const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabaseAuth = authEnabled && url && publishableKey
  ? createClient(url, publishableKey, { auth: { autoRefreshToken: true, persistSession: true } })
  : null;

export async function getAccessToken(): Promise<string | null> {
  if (!supabaseAuth) return null;
  const { data, error } = await supabaseAuth.auth.getSession();
  if (error) throw error;
  return data.session?.access_token ?? null;
}
