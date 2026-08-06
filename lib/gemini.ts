import { supabase } from '@/lib/supabase';

const RETRY_DELAY_MS = 1500;
const MAX_RETRIES = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─── Chat principal ────────────────────────────────────────────────────────────

export async function callGemini(
  history: { role: string; parts: { text: string }[] }[]
): Promise<string> {
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables.');
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) {
    throw new Error('No active session.');
  }

  const url = `${supabaseUrl}/functions/v1/chat`;
  const body = JSON.stringify({ history });

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
          'apikey': supabaseAnonKey,
        },
        body,
      });

      // Cold start o Gemini momentáneamente caído → reintentamos.
      // OJO: un 503 por techo global de mensajes (SERVICE_AT_CAPACITY) NO es
      // transitorio — no tiene sentido reintentar, hay que cortar al toque.
      if (response.status === 502 || response.status === 503) {
        const errorBody = await response.json().catch(() => ({}));

        if (errorBody.error === 'SERVICE_AT_CAPACITY') {
          throw new Error('SERVICE_AT_CAPACITY');
        }

        if (attempt < MAX_RETRIES) {
          if (__DEV__) {
            console.log(
              `[gemini] Edge Function devolvió ${response.status}, reintentando (${attempt}/${MAX_RETRIES})...`
            );
          }
          await sleep(RETRY_DELAY_MS);
          continue;
        }
        throw new Error('El servidor no está disponible. Intentá de nuevo en un momento.');
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        if (errorData.error === 'RATE_LIMIT_EXCEEDED') {
          throw new Error('RATE_LIMIT_EXCEEDED');
        }
        throw new Error(`Edge Function error: ${response.status}`);
      }

      const data = await response.json();
      return data.text as string;

    } catch (error) {
      // Error de red (sin respuesta HTTP) → reintentamos
      if (error instanceof TypeError && attempt < MAX_RETRIES) {
        if (__DEV__) {
          console.log(`[gemini] Error de red, reintentando (${attempt}/${MAX_RETRIES})...`);
        }
        await sleep(RETRY_DELAY_MS);
        lastError = error as Error;
        continue;
      }
      throw error;
    }
  }

  throw lastError ?? new Error('Error desconocido.');
}

// ─── Warm-up (evita cold start cuando el usuario abre el chat) ─────────────────

export async function warmUpEdgeFunction(): Promise<void> {
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) return;

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) return;

  try {
    await fetch(`${supabaseUrl}/functions/v1/chat`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'apikey': supabaseAnonKey,
      },
    });
  } catch {
    // Silencioso — si falla el ping el retry en callGemini lo cubre
  }
}

// ─── Título de conversación ────────────────────────────────────────────────────
//
// Llama a la Edge Function en vez de Gemini directamente para no exponer
// EXPO_PUBLIC_GEMINI_API_KEY en el cliente.
//
// Requiere que la Edge Function soporte el campo `titleOnly: true` en el body
// y devuelva { title: string } en ese caso. Ver supabase/functions/chat/index.ts.

export async function generateConversationTitle(firstMessage: string): Promise<string> {
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) return 'Nueva conversación';

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) return 'Nueva conversación';

  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
        'apikey': supabaseAnonKey,
      },
      body: JSON.stringify({ titleOnly: true, message: firstMessage }),
    });

    if (!response.ok) return 'Nueva conversación';

    const data = await response.json();
    return (data.title as string)?.trim() || 'Nueva conversación';
  } catch {
    return 'Nueva conversación';
  }
}

// ─── Resumen / extracción de memoria ──────────────────────────────────────────

export async function summarizeConversation(
  conversationId: string
): Promise<void> {
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) return;

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) return;

  try {
    await fetch(`${supabaseUrl}/functions/v1/summarize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
        'apikey': supabaseAnonKey,
      },
      body: JSON.stringify({ conversationId }),
    });
  } catch {
    // Silencioso — nunca debe afectar al usuario
  }
}
