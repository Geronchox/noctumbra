import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { supabase } from '../lib/supabase';
import type { Session, User } from '@supabase/supabase-js';

const ONBOARDING_DRAFT_KEY = 'noctumbra_onboarding_draft';

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function flushOnboardingDraftIfPresent(accessToken: string) {
  const draft = await SecureStore.getItemAsync(ONBOARDING_DRAFT_KEY).catch(() => null);
  if (!draft) return; // nothing to do — cheap no-op on every normal auth event

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return;

  try {
    const answers = JSON.parse(draft);
    const response = await fetch(`${supabaseUrl}/functions/v1/save-onboarding-profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
        'apikey': supabaseAnonKey,
      },
      body: JSON.stringify({ answers }),
    });

    if (response.ok) {
      // Only delete on confirmed success — if this fails (network, 5xx),
      // the draft stays and the next auth event (app reopen, token refresh)
      // retries automatically. No manual retry/backoff needed.
      await SecureStore.deleteItemAsync(ONBOARDING_DRAFT_KEY);
    } else if (__DEV__) {
      console.log('[onboarding-flush] server rejected draft, will retry later:', response.status);
    }
  } catch (err) {
    if (__DEV__) {
      console.log('[onboarding-flush] failed, will retry on next auth event:', err);
    }
    // Silencioso en producción — nunca debe romper el login del usuario.
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const isFlushingRef = useRef(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
      if (session?.access_token) {
        void maybeFlush(session.access_token);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
      if (session?.access_token) {
        void maybeFlush(session.access_token);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function maybeFlush(accessToken: string) {
    // Guard against two near-simultaneous auth events both racing into the
    // network call. Not strictly required for correctness (the upsert is
    // idempotent either way) but avoids a redundant duplicate request.
    if (isFlushingRef.current) return;
    isFlushingRef.current = true;
    try {
      await flushOnboardingDraftIfPresent(accessToken);
    } finally {
      isFlushingRef.current = false;
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ session, user, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext must be used within an AuthProvider');
  }
  return context;
}
