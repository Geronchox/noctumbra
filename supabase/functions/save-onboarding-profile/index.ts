import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Maps each answer to the phrase that gets injected into Gemini's system
// prompt. This mapping is intentionally kept server-side (not in the mobile
// bundle) so wording can be iterated on via `supabase functions deploy`
// without requiring an app store release.
//
// IMPORTANT: questionId values must match app/onboarding-quiz.tsx. Unknown
// questionIds are silently skipped (not an error) to tolerate drift between
// client and server over time.

type ChoiceIntensityAnswer = {
  type: 'choice_intensity';
  questionId: string;
  selected: 'A' | 'B';
  intensity: number;
};

type SingleSelectAnswer = {
  type: 'single_select';
  questionId: string;
  selectedOptionId: string;
};

type Answer = ChoiceIntensityAnswer | SingleSelectAnswer;

function intensityWord(intensity: number): string {
  if (intensity >= 4) return 'fuertemente';
  if (intensity <= 2) return 'levemente';
  return 'moderadamente';
}

const CHOICE_INTENSITY_MAP: Record<string, { A: string; B: string }> = {
  rhythm: {
    A: 'prefiere hablar los problemas apenas aparecen, no darles vueltas antes',
    B: 'prefiere procesar las cosas en su cabeza antes de ponerlas en palabras',
  },
  style: {
    A: 'responde mejor a preguntas que lo ayuden a pensar, no solo a que lo escuchen',
    B: 'prefiere poder escribir y ser escuchado, sin muchas preguntas de vuelta',
  },
  usage_pattern: {
    A: 'usa este espacio para momentos puntuales de decisión o crisis, no como hábito diario',
    B: 'busca un hábito diario de reflexión, no solo momentos puntuales',
  },
  tone: {
    A: 'prefiere un tono directo y concreto',
    B: 'prefiere un tono cálido y pausado',
  },
  depth: {
    A: 'agradece que se le repregunte si da respuestas cortas',
    B: 'prefiere que se respete si no quiere profundizar en algo',
  },
};

const SINGLE_SELECT_MAP: Record<string, Record<string, string>> = {
  focus_area: {
    work_study: 'el área que más lo trae a este espacio es trabajo o estudio',
    relationships: 'el área que más lo trae a este espacio son sus vínculos',
    self_knowledge: 'el área que más lo trae a este espacio es el autoconocimiento',
    mood_anxiety: 'el área que más lo trae a este espacio es su ansiedad o estado de ánimo',
  },
};

function buildProfileText(answers: Answer[]): string | null {
  const lines: string[] = [];

  for (const answer of answers) {
    if (answer.type === 'choice_intensity') {
      const mapping = CHOICE_INTENSITY_MAP[answer.questionId];
      if (!mapping) continue; // unknown questionId — skip, don't error
      const phrase = mapping[answer.selected];
      if (!phrase) continue;
      lines.push(`${phrase} (${intensityWord(answer.intensity)})`);
    } else if (answer.type === 'single_select') {
      const mapping = SINGLE_SELECT_MAP[answer.questionId];
      if (!mapping) continue;
      const phrase = mapping[answer.selectedOptionId];
      if (!phrase) continue;
      lines.push(phrase);
    }
  }

  if (lines.length === 0) return null;
  return lines.join('. ') + '.';
}

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseServiceKey) {
    return new Response(JSON.stringify({ error: 'Missing environment variables' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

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
  const answers = body.answers as Answer[];

  if (!answers || !Array.isArray(answers) || answers.length === 0) {
    return new Response(JSON.stringify({ error: 'Missing or empty answers' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const profileText = buildProfileText(answers);

  if (!profileText) {
    // All questionIds were unrecognized — nothing to save, not an error.
    return new Response(JSON.stringify({ saved: false, reason: 'no_valid_answers' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const { error: upsertError } = await supabase
      .from('user_memory')
      .upsert(
        { user_id: user.id, type: 'onboarding_profile', content: profileText, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,type' }
      );

    if (upsertError) {
      console.error('[save-onboarding-profile] upsert failed:', upsertError);
      return new Response(JSON.stringify({ error: 'Upsert failed' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  } catch (err) {
    console.error('[save-onboarding-profile] unexpected error:', err);
    return new Response(JSON.stringify({ error: 'Unexpected error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ saved: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
