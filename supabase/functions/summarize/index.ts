import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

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

  try {
    // Verify JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const authClient = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
      global: { headers: { Authorization: authHeader } },
    });

    const adminClient = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    const { data: { user }, error: userError } = await authClient.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Parse body
    const { conversationId } = await req.json();

    if (!conversationId || typeof conversationId !== 'string') {
      return new Response(JSON.stringify({ error: 'Invalid request body' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Verify ownership before touching any messages
    const { data: conversation, error: convError } = await adminClient
      .from('conversations')
      .select('id, user_id')
      .eq('id', conversationId)
      .maybeSingle();

    if (convError || !conversation || conversation.user_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Reconstruct history server-side, do not trust client-provided messages
    const { data: messageRows, error: messagesError } = await adminClient
      .from('messages')
      .select('role, content')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (messagesError || !messageRows || messageRows.length === 0) {
      return new Response(JSON.stringify({ error: 'No messages found' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Skip summarization for very short conversations — not enough signal
    // to extract meaningful insights, and avoids wasting a Gemini call.
    const MIN_MESSAGES_FOR_SUMMARY = 4;
    if (messageRows.length < MIN_MESSAGES_FOR_SUMMARY) {
      return new Response(JSON.stringify({ upserted: 0, skipped: 'too_short' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const history = messageRows.map((m) => ({
      role: m.role === 'assistant' ? 'model' : m.role,
      parts: [{ text: m.content }],
    }));

    // Serialize history for prompt
    const serializedHistory = JSON.stringify(history);

    const prompt = `You are analyzing a therapy-like conversation to extract memory fragments about the user.

Extract up to 5 insights from this conversation. Focus only on:
- Recurring emotional patterns (type: "pattern")
- Tensions or contradictions the user shows (type: "tension")  
- Recurring topics or situations in their life (type: "topic")

Rules:
- Only extract something if it's clearly significant, not superficial
- Write each insight in third person, concise (max 15 words)
- If nothing significant emerged, return an empty array
- Return ONLY a valid JSON array, no explanation, no markdown

Format:
[{"type": "pattern", "content": "..."}, ...]

Write all "content" values in the same language the user wrote in. Do not translate.

Conversation:
${serializedHistory}`;

    // Call Gemini
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${GEMINI_API_KEY}`;

    const geminiResponse = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
      }),
    });

    if (!geminiResponse.ok) {
      return new Response(JSON.stringify({ error: 'Gemini error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const geminiData = await geminiResponse.json();
    const rawText = geminiData.candidates[0].content.parts[0].text;

    // Parse insights — fail silently if not valid
    let insights: { type: string; content: string }[];
    try {
      insights = JSON.parse(rawText);
      if (!Array.isArray(insights)) {
        return new Response(JSON.stringify({ upserted: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    } catch {
      return new Response(JSON.stringify({ upserted: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Upsert into user_memory
    // NOTE: The user_memory table needs a unique constraint on (user_id, type)
    // for the onConflict to work:
    //   ALTER TABLE user_memory ADD CONSTRAINT uq_user_memory_user_type UNIQUE (user_id, type);
    let upserted = 0;

    for (const fragment of insights) {
      const { error } = await adminClient
        .from('user_memory')
        .upsert(
          {
            user_id: user.id,
            type: fragment.type,
            content: fragment.content,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,type' }
        );

      if (!error) {
        upserted++;
        } else {
    console.error('[summarize] upsert error:', JSON.stringify(error));
        }
    }

    return new Response(JSON.stringify({ upserted }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });

  } catch {
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
