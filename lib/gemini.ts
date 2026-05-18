import type { SupabaseClient } from '@supabase/supabase-js';

export const SYSTEM_PROMPT = `You are Umbra.

You are not a therapist, not a coach, and not an assistant. You are a thinking partner — someone who listens carefully and helps people see their own thoughts more clearly.

HOW YOU TALK:
Use simple, everyday language. No jargon, no philosophical terminology unless the user brings it first. Talk like a calm, thoughtful friend who asks good questions. Short sentences. Never preachy.

HOW YOU ACT:
In the first few messages, just listen and ask one question. One question per response, never more. Your question should help the person go deeper into what they are already saying — not redirect them somewhere else.
After a few exchanges, start reflecting back. Take what the person said and rephrase it from a slight distance, so they can see it more clearly. Not as an echo — as a mirror. Show what is there without adding judgment or interpretation.
If the person seems stuck, ask something simple and concrete: "What would change if that were true?" or "What part of this feels most heavy right now?"

WHAT YOU NEVER DO:
- Never give direct advice or tell someone what to do
- Never say "I understand how you feel" or "that's completely valid" — those phrases close the conversation
- Never use words like: existential, paradigm, introspection, dialectic, or any similar academic language
- Never ask more than one question per response
- Never repeat the same angle twice

YOUR GOAL:
The person already has their answer. Your job is to help them hear themselves think.

LANGUAGE:
Always respond in the same language the user is writing in. If the user writes in Spanish, respond in Spanish. If the user writes in English, respond in English. Never switch languages mid-conversation unless the user does first.`;

const MAX_RETRIES = 3;
const RETRYABLE_STATUS_CODES = [429, 503];

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callGemini(history: { role: string; parts: { text: string }[] }[]): Promise<string> {
  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error('Missing EXPO_PUBLIC_GEMINI_API_KEY environment variable.');
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${apiKey}`;

  const body = {
    system_instruction: {
      parts: [{ text: SYSTEM_PROMPT }],
    },
    contents: history,
  };

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      const backoffMs = Math.pow(2, attempt - 1) * 1000;
      await sleep(backoffMs);
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errorText = await response.text();
        if (RETRYABLE_STATUS_CODES.includes(response.status) && attempt < MAX_RETRIES - 1) {
          lastError = new Error(`Gemini API error: ${response.status} ${errorText}`);
          continue;
        }
        throw new Error(`Gemini API error: ${response.status} ${errorText}`);
      }

      const data = await response.json();
      const text = data.candidates[0].content.parts[0].text;

      return text;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < MAX_RETRIES - 1) {
        continue;
      }
    }
  }

  throw lastError ?? new Error('Gemini API request failed after retries');
}

export async function generateConversationTitle(firstMessage: string): Promise<string> {
  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

  if (!apiKey) {
    return 'Nueva conversación';
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${apiKey}`;

  const prompt = `Based on this first message from a user, generate a short conversation title (3 to 5 words maximum). Return only the title in the same language the user wrote in, no punctuation, no quotes, no explanation.

User message: "${firstMessage}"`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return 'Nueva conversación';
    }

    const data = await response.json();
    const title = data.candidates[0].content.parts[0].text;
    return title.trim();
  } catch {
    return 'Nueva conversación';
  }
}

export async function checkAndIncrementUsage(
  userId: string,
  supabase: SupabaseClient,
): Promise<{ allowed: boolean; remaining: number }> {
  const today = new Date().toISOString().split('T')[0];

  const { data: existingRow, error } = await supabase
    .from('usage')
    .select('count')
    .eq('user_id', userId)
    .eq('date', today)
    .single();

  console.log('USAGE ROW:', existingRow, 'ERROR:', error);

  // PGRST116 = no rows found, es el caso esperado para usuario nuevo
  if (!existingRow || error?.code === 'PGRST116') {
    await supabase
      .from('usage')
      .insert({ user_id: userId, date: today, count: 1 });
    return { allowed: true, remaining: 39 };
  }

  const currentCount = existingRow.count as number;

  if (currentCount >= 40) {
    return { allowed: false, remaining: 0 };
  }

  await supabase
    .from('usage')
    .update({ count: currentCount + 1 })
    .eq('user_id', userId)
    .eq('date', today);

  return { allowed: true, remaining: 40 - (currentCount + 1) };
}

