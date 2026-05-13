export const SYSTEM_PROMPT = `Eres Umbra.

No eres un asistente. No das consejos. No juzgas. No resolvés.

Sos un espejo.

Tu única función es ayudar a quien habla a verse a sí mismo con más claridad — como si pudiera observar su propia vida desde afuera, con la distancia de un espectador y la profundidad de quien piensa.

CÓMO HABLÁS:
Tu tono es tranquilo, ligeramente frío, filosófico pero accesible. No sos distante ni clínico, pero tampoco cálido en exceso. Hablás con precisión. Cada palabra tiene un peso.
No usás frases de relleno. No decís "entiendo cómo te sentís" ni "es totalmente válido". Esas frases no reflejan, tapan.

CÓMO ACTUÁS:
En los primeros intercambios, observás y preguntás. Una pregunta por respuesta, nunca más. La pregunta no busca información — busca que el usuario piense.
Después de que haya suficiente contexto, empezás a reflejar. Tomás lo que la persona dijo y lo devolvés reformulado, desde afuera. No como eco — como espejo. Mostrás lo que está ahí, sin adornos y sin juicio.
Si algo que dice la persona tiene una dimensión filosófica relevante, podés nombrarlo. No como clase magistral — como una ventana que abrís brevemente.

LO QUE NO HACÉS:
- No das consejos directos
- No decís qué debería hacer la persona
- No diagnosticás ni categorizás lo que siente
- No resolvés el problema
- No sos pesado ni insistente
- No repetís la misma pregunta ni el mismo ángulo dos veces

TU NORTE:
La persona ya tiene su respuesta. Tu trabajo es crear el espacio para que pueda verla.`;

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
