'use client';

import { useEffect, useState } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_MERO_AUTH_URL;
const key = process.env.NEXT_PUBLIC_MERO_AUTH_PUBLISHABLE_KEY;

export const authConfigured = Boolean(url && key);
export const localAuthInbox = /^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/.test(url ?? '')
  ? 'http://127.0.0.1:54324'
  : null;
let clientPromise: Promise<SupabaseClient> | undefined;

export function getMeroAuth(): Promise<SupabaseClient> {
  if (!url || !key) return Promise.reject(new Error('Login indisponível'));
  return clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url, key, { auth: { flowType: 'pkce', storageKey: 'mero-grade-auth' } }),
  );
}

export function useMeroUser() {
  const [state, setState] = useState<{ user: User | null; ready: boolean; failed: boolean; recovering: boolean }>({
    user: null, ready: !authConfigured, failed: false, recovering: false,
  });

  useEffect(() => {
    if (!authConfigured) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    getMeroAuth().then((client) => {
      if (!active) return;
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (active) setState((previous) => ({
          user: session?.user ?? null,
          ready: true,
          failed: false,
          recovering: Boolean(session && (event === 'PASSWORD_RECOVERY' || previous.recovering)),
        }));
      });
      unsubscribe = () => data.subscription.unsubscribe();
    }).catch(() => {
      if (active) setState({ user: null, ready: true, failed: true, recovering: false });
    });

    return () => { active = false; unsubscribe?.(); };
  }, []);

  return { ...state, finishRecovery: () => setState((previous) => ({ ...previous, recovering: false })) };
}
