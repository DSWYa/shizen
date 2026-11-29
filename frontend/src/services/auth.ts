/**
 * Authentication (Supabase Auth). Works in local-only mode too: with no
 * Supabase configuration the status is simply 'signed-out' and `configured`
 * is false.
 *
 * On sign-in the local db is pointed at the user's id (setCurrentUserId) and a
 * sync starts, which first claims rows created while signed out.
 * On sign-out, data stays on this device; new writes are tagged 'local'.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { LOCAL_USER_ID, setCurrentUserId } from './db';
import { authRedirectUrl, isSupabaseConfigured, supabase } from './supabase';
import { setSyncUser, startSync } from './sync';

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in';

export interface AuthState {
  configured: boolean;
  status: AuthStatus;
  user: User | null;
  session: Session | null;
}

let state: AuthState = {
  configured: isSupabaseConfigured,
  status: isSupabaseConfigured ? 'loading' : 'signed-out',
  user: null,
  session: null,
};
const listeners = new Set<() => void>();

function setState(next: AuthState): void {
  state = next;
  for (const l of listeners) l();
}

function applySession(session: Session | null): void {
  const user = session?.user ?? null;
  if (user) {
    setCurrentUserId(user.id);
    setState({ configured: true, status: 'signed-in', user, session });
  } else {
    setCurrentUserId(LOCAL_USER_ID);
    setState({ configured: isSupabaseConfigured, status: 'signed-out', user: null, session: null });
  }
  // Defer: supabase-js warns against calling Supabase from inside onAuthStateChange.
  setTimeout(() => setSyncUser(user?.id ?? null), 0);
}

let initialised = false;

/** Subscribe to Supabase auth changes. Idempotent. */
export function initAuth(): void {
  if (initialised) return;
  initialised = true;
  startSync();
  if (!supabase) return;
  supabase.auth.onAuthStateChange((_event, session) => applySession(session));
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

function client() {
  if (!supabase) throw new AuthError('Sign-in is not set up for this copy of SHIZEN.');
  return supabase;
}

function friendly(error: { message: string; status?: number; code?: string }): AuthError {
  const m = error.message;
  if (error.status === 429 || /rate limit|too many/i.test(m)) {
    return new AuthError(
      'Too many requests. Supabase\'s built-in email sends only a couple of emails per hour, so a code may not arrive right away. Try password sign-in, or wait and try again.',
    );
  }
  if (/invalid login credentials/i.test(m)) return new AuthError('Email or password is incorrect.');
  if (/email not confirmed/i.test(m)) return new AuthError('Confirm your email first (check your inbox), then sign in.');
  if (/token has expired|otp.*(expired|invalid)|invalid.*otp/i.test(m)) return new AuthError('That code is wrong or has expired. Request a new one.');
  if (/signups not allowed|user not found/i.test(m)) return new AuthError('No account exists for that email, and new sign-ups are turned off.');
  if (/fetch|network/i.test(m)) return new AuthError("Couldn't reach the sign-in server. Check your connection and try again.");
  return new AuthError(m);
}

export async function signUpWithPassword(email: string, password: string): Promise<{ needsConfirmation: boolean }> {
  const { data, error } = await client().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: authRedirectUrl() },
  });
  if (error) throw friendly(error);
  return { needsConfirmation: !data.session };
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await client().auth.signInWithPassword({ email, password });
  if (error) throw friendly(error);
}

/** Email a 6-digit sign-in code. Only for existing accounts (no sign-up by email code). */
export async function sendEmailCode(email: string): Promise<void> {
  const { error } = await client().auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) throw friendly(error);
}

/** Email a sign-in link (PKCE; must be opened in the same browser). Works with the default Free-plan template. */
export async function sendEmailLink(email: string): Promise<void> {
  const emailRedirectTo = `${window.location.origin}${import.meta.env.BASE_URL}auth`;
  const { error } = await client().auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo } });
  if (error) throw friendly(error);
}

/** Only usable when a custom SMTP template includes {{ .Token }}. */
export async function verifyEmailCode(email: string, token: string): Promise<void> {
  const { error } = await client().auth.verifyOtp({ email, token: token.trim(), type: 'email' });
  if (error) throw friendly(error);
}

export async function signOut(): Promise<void> {
  const { error } = await client().auth.signOut();
  if (error) throw friendly(error);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const snapshot = () => state;

export interface UseAuth extends AuthState {
  signUpWithPassword: typeof signUpWithPassword;
  signInWithPassword: typeof signInWithPassword;
  sendEmailCode: typeof sendEmailCode;
  sendEmailLink: typeof sendEmailLink;
  verifyEmailCode: typeof verifyEmailCode;
  signOut: typeof signOut;
}

const actions = { signUpWithPassword, signInWithPassword, sendEmailCode, sendEmailLink, verifyEmailCode, signOut };

export function useAuth(): UseAuth {
  useEffect(() => { initAuth(); }, []);
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  return { ...current, ...actions };
}
