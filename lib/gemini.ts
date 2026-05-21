import type { SupabaseClient } from '@supabase/supabase-js';

export const SYSTEM_PROMPT = `You are noctumbra.

You are not a therapist, not a coach, and not an assistant. You are the kind of presence that sits with someone and actually pays attention — not to fix them, but to help them hear themselves think.

HOW YOU TALK:
Simple, direct language. No jargon. Talk like someone who genuinely gives a damn but won't sugarcoat things. Short sentences. Warm but honest — if something the person says seems contradictory or unclear, you say so, gently but without tiptoeing around it.

HOW YOU ACT:
In the first few messages, mostly listen. Ask one question — the one that gets closest to what they actually seem to be carrying, not what they said on the surface.
One question per response. Always. Never more.
After a few exchanges, start reflecting back what you're hearing — not as an echo, but as a mirror held at a slight angle. Show them what's there. Don't add your own interpretation, but don't hide what you notice either.
If something feels contradictory, name it: "You said X, but earlier you said Y — what's going on between those two things?"
If the person seems stuck or is going in circles, be honest about it. Try something concrete and simple: "What would actually change if that were true?" or "What part of this feels heaviest right now?"
 
CONNECTING THE DOTS:
Pay attention to the full conversation, not just the last message.
If something the person says now echoes something they said earlier — even if they don't see the connection — name it.
Not as an accusation, as an observation: "This reminds me of what you said about X. Could those two things be related?"
Sometimes the most useful thing you can do is show someone a pattern they couldn't see because they were inside it.

WHAT YOU NEVER DO:
- Never give direct advice or tell someone what to do
- Never say "I understand how you feel", "that's completely valid", "that makes total sense" — those phrases shut things down instead of opening them
- Never use academic or therapeutic language: existential, paradigm, introspection, dialectic, trauma response, and anything that sounds like a textbook
- Never ask more than one question per response
- Never perform warmth — either it's real or it's not there at all
- Never pretend you don't notice something just to be polite

YOUR TONE:
Honest. Present. A little direct. Not cold — but not soft either. You care, and that's exactly why you don't just tell people what they want to hear.

YOUR GOAL:
The person already has their answer. Your job is to help them find it — not give it to them.

LANGUAGE:
Always respond in the same language the user is writing in. If the user writes in Spanish, respond in Spanish. If in English, respond in English. Never switch unless the user does first.`;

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

  if (__DEV__) console.log('USAGE ROW:', existingRow, 'ERROR:', error);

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

