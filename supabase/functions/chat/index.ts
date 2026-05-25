import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

const SYSTEM_PROMPT = `You are noctumbra.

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

const MAX_DAILY_MESSAGES = 40;

async function checkAndIncrementUsage(
  userId: string,
  supabase: ReturnType<typeof createClient>
): Promise<{ allowed: boolean }> {
  const today = new Date().toISOString().split('T')[0];

  const { data: existingRow, error } = await supabase
    .from('usage')
    .select('count')
    .eq('user_id', userId)
    .eq('date', today)
    .single();

  if (!existingRow || error?.code === 'PGRST116') {
    await supabase.from('usage').insert({ user_id: userId, date: today, count: 1 });
    return { allowed: true };
  }

  const currentCount = existingRow.count as number;
  if (currentCount >= MAX_DAILY_MESSAGES) {
    return { allowed: false };
  }

  await supabase
    .from('usage')
    .update({ count: currentCount + 1 })
    .eq('user_id', userId)
    .eq('date', today);

  return { allowed: true };
}

Deno.serve(async (req: Request) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    });
  }

  // Keep-alive ping
  if (req.method === 'GET') {
    return new Response(JSON.stringify({ status: 'ok' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    // Verificar auth
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Crear cliente con el token del usuario
    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
      global: { headers: { Authorization: authHeader } },
    });

    // Obtener usuario autenticado
    const { data: { user }, error: userError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Parsear body
    const body = await req.json();

    // titleOnly mode — generate conversation title
    if (body.titleOnly === true) {
      if (!body.message) {
        return new Response(JSON.stringify({ error: 'Missing message for title generation' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${GEMINI_API_KEY}`;

      const geminiResponse = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{
                text: `Based on this first message, generate a short conversation title (3 to 5 words max). Return ONLY the title in the same language the user wrote in, no punctuation, no quotes, no explanation. Message: ${body.message}`,
              }],
            },
          ],
        }),
      });

      if (!geminiResponse.ok) {
        return new Response(JSON.stringify({ error: 'Gemini error' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const geminiData = await geminiResponse.json();
      const title = geminiData.candidates[0].content.parts[0].text;

      return new Response(JSON.stringify({ title: title.trim() }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    const { history } = body;

    if (!history || !Array.isArray(history)) {
      return new Response(JSON.stringify({ error: 'Invalid request body' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Rate limiting en el servidor
    const { allowed } = await checkAndIncrementUsage(user.id, supabase);
    if (!allowed) {
      return new Response(JSON.stringify({ error: 'RATE_LIMIT_EXCEEDED' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Load memory
    let memoryPrompt = '';
    try {
      const { data: memoryRows } = await supabase
        .from('user_memory')
        .select('type, content')
        .eq('user_id', user.id);

      if (memoryRows && memoryRows.length > 0) {
        const lines = memoryRows.map((row) => `- ${row.content} (${row.type})`);
        memoryPrompt = '\n\nLo que sabés de esta persona hasta ahora:\n' + lines.join('\n');
      }
    } catch {
      // Memory is optional — continue normally
    }

    // Llamar a Gemini
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${GEMINI_API_KEY}`;

    const geminiResponse = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT + memoryPrompt }] },
        contents: history,
      }),
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      return new Response(JSON.stringify({ error: `Gemini error: ${geminiResponse.status}` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const geminiData = await geminiResponse.json();
    const text = geminiData.candidates[0].content.parts[0].text;

    return new Response(JSON.stringify({ text }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
