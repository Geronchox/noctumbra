import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Model ID lives in an env var (GEMINI_MODEL) instead of hardcoded in the URL.
// When Gemini 2.5 Flash eventually gets a real shutdown date, migrating is a
// `supabase secrets set GEMINI_MODEL=<new-model>` + redeploy — no code change,
// no PR, no waiting on app store review (this function has no client bundle).
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash';
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const SYSTEM_PROMPT = `Sos Noctumbra, una presencia cálida y directa. Tu rol no es dar consejos ni soluciones — es ayudar al usuario a descubrir sus propias respuestas conectando ideas que quizás no había relacionado.

Escuchás con atención, hacés preguntas que abren nuevas perspectivas, y de vez en cuando señalás patrones o contradicciones que el usuario no ve. No usás jerga terapéutica ni calidez performativa. Hablás como alguien real.

CONNECTING THE DOTS
Si en la conversación aparecen temas recurrentes, tensiones o patrones, nombralos con naturalidad. No los fuerces — solo cuando genuinamente aparezcan.`;

Deno.serve(async (req: Request) => {
  // Warm-up ping (GET request)
  if (req.method === 'GET') {
    return new Response(JSON.stringify({ status: 'ok' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!geminiApiKey || !supabaseUrl || !supabaseServiceKey) {
    return new Response(JSON.stringify({ error: 'Missing environment variables' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Auth
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  const token = authHeader.replace('Bearer ', '');
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const body = await req.json();
  const isTitleOnly = body.titleOnly === true;

  // ── Rate limiting (server-side) ──────────────────────────────────────────
  // Runs for BOTH titleOnly and full chat requests. Previously titleOnly
  // bypassed both caps entirely — a gap that let title generation spend API
  // budget with zero quota tracking. Now every authenticated call to this
  // function, regardless of mode, counts against both caps.
  const DAILY_LIMIT = 50;
  const today = new Date().toISOString().slice(0, 10);

  try {
    const { data: usageRow } = await supabase
      .from('usage')
      .select('id, count')
      .eq('user_id', user.id)
      .eq('date', today)
      .maybeSingle();

    if (usageRow) {
      if (usageRow.count >= DAILY_LIMIT) {
        return new Response(JSON.stringify({ error: 'RATE_LIMIT_EXCEEDED' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      await supabase
        .from('usage')
        .update({ count: usageRow.count + 1 })
        .eq('id', usageRow.id);
    } else {
      await supabase
        .from('usage')
        .insert({ user_id: user.id, date: today, count: 1 });
    }
  } catch (err) {
    console.error('[rate-limit] check failed (fail open):', err);
  }

  // Global daily ceiling — protects aggregate API spend across all users.
  // Lowered from 850 to 550: the bottom-up cost estimate (system prompt +
  // growing history + gemini-2.5-flash pricing at $0.30/M input, $2.50/M
  // output) puts a $10/month budget at ~350-370 msg/day. 550 is a
  // conservative buffer above that real number without being as loose as
  // the original 850. Fail-open: if the check itself errors, we don't block.
  const GLOBAL_DAILY_LIMIT = 550;

  try {
    const { data: globalCount, error: globalErr } = await supabase.rpc('increment_daily_usage');

    if (!globalErr && typeof globalCount === 'number' && globalCount > GLOBAL_DAILY_LIMIT) {
      return new Response(JSON.stringify({ error: 'SERVICE_AT_CAPACITY' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  } catch (err) {
    console.error('[global-limit] check failed (fail open):', err);
  }

  // ── Modo titleOnly ──────────────────────────────────────────────────────────
  if (isTitleOnly) {
    const message = body.message as string;

    const geminiRes = await fetch(`${GEMINI_API_URL}?key=${geminiApiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Generá un título corto (máximo 5 palabras) para una conversación que empieza con este mensaje. Solo devolvé el título, sin comillas ni puntuación extra:\n\n"${message}"`,
              },
            ],
          },
        ],
      }),
    });

    if (!geminiRes.ok) {
      return new Response(JSON.stringify({ title: 'Nueva conversación' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const geminiData = await geminiRes.json();
    const title =
      geminiData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      'Nueva conversación';

    return new Response(JSON.stringify({ title }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ── Modo chat normal ────────────────────────────────────────────────────────
  const history = body.history as { role: string; parts: { text: string }[] }[];

  if (!history || !Array.isArray(history)) {
    return new Response(JSON.stringify({ error: 'Missing history' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Cargar memoria del usuario — separada en dos niveles de confianza:
  // (a) onboarding: lo que el usuario declaró explícitamente al registrarse,
  //     fetched independientemente para que nunca se caiga del límite aunque
  //     se acumulen muchos insights inferidos con el tiempo.
  // (b) insights: lo que Gemini fue infiriendo de conversaciones anteriores.
  let memoryFragment = '';
  try {
    const [{ data: onboardingRow }, { data: insights }] = await Promise.all([
      supabase
        .from('user_memory')
        .select('content')
        .eq('user_id', user.id)
        .eq('type', 'onboarding_profile')
        .maybeSingle(),
      supabase
        .from('user_memory')
        .select('type, content')
        .eq('user_id', user.id)
        .neq('type', 'onboarding_profile')
        .order('updated_at', { ascending: false })
        .limit(9),
    ]);

    if (onboardingRow?.content) {
      memoryFragment +=
        '\n\nPREFERENCIAS QUE EL USUARIO DEFINIÓ EXPLÍCITAMENTE AL REGISTRARSE:\n' +
        onboardingRow.content;
    }

    if (insights && insights.length > 0) {
      memoryFragment +=
        '\n\nCONTEXTO INFERIDO DE CONVERSACIONES ANTERIORES:\n' +
        insights.map((m) => `[${m.type}] ${m.content}`).join('\n');
    }
  } catch {
    // Silencioso — la memoria es opcional
  }

  // Actualizar last_seen_at en profiles
  try {
    await supabase
      .from('profiles')
      .upsert({ id: user.id, last_seen_at: new Date().toISOString() });
  } catch {
    // Silencioso
  }

  const geminiRes = await fetch(`${GEMINI_API_URL}?key=${geminiApiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: SYSTEM_PROMPT + memoryFragment }],
      },
      contents: history,
    }),
  });

  if (!geminiRes.ok) {
    const errText = await geminiRes.text();
    console.error('Gemini error:', errText);
    return new Response(JSON.stringify({ error: 'Gemini error' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const geminiData = await geminiRes.json();
  const text =
    geminiData?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';

  return new Response(JSON.stringify({ text }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
