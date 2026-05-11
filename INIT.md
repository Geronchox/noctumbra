# Umbra — INIT

## Qué es este proyecto

Umbra es una app móvil de reflexión personal. La IA actúa como espejo — ayuda al usuario a verse desde afuera, con perspectiva filosófica y escucha activa. No es un chatbot genérico.

---

## Reglas que siempre debés seguir

- Respetar estrictamente la estructura de carpetas definida abajo. No crear archivos en ubicaciones distintas.
- No implementar nada fuera del MVP. Si algo no está en este documento, no existe todavía.
- Todo el código en TypeScript. Sin excepciones.
- No inventar lógica de auth. Supabase Auth maneja todo el ciclo de sesión.
- No agregar validaciones redundantes en el cliente para lo que ya cubre RLS.
- El modelo de Gemini va en una sola constante en `lib/gemini.ts`, fácilmente intercambiable.
- Código explícito y verboso. Sin abstracciones innecesarias.

---

## Stack

| Capa | Tecnología |
|------|-----------|
| Frontend | Expo / React Native |
| Routing | Expo Router (file-based) |
| Backend / Auth / DB | Supabase |
| IA | Google Gemini 2.5 Flash o Flash-Lite |
| Lenguaje | TypeScript |

---

## Pantallas del MVP (en orden de construcción)

1. **Onboarding** `app/onboarding.tsx` — Una pantalla. Qué es Umbra + botón de entrar.
2. **Auth** `app/auth.tsx` — Login y registro con Supabase Auth.
3. **Historial** `app/(main)/chat/index.tsx` — Lista de conversaciones del usuario.
4. **Chat** `app/(main)/chat/[id].tsx` — Conversación específica con la IA.

---

## Estructura de carpetas

```
umbra/
├── app/
│   ├── _layout.tsx               # Root layout, maneja auth state
│   ├── index.tsx                 # Redirige según si hay sesión o no
│   ├── onboarding.tsx
│   ├── auth.tsx
│   └── (main)/
│       ├── _layout.tsx           # Layout del área autenticada (requiere sesión)
│       ├── new.tsx               # Crear nueva conversación
│       └── chat/
│           ├── index.tsx         # Historial — lista de conversaciones
│           └── [id].tsx          # Chat — conversación específica
│
├── components/
│   ├── ui/
│   │   ├── Button.tsx
│   │   └── Input.tsx
│   └── chat/
│       ├── MessageBubble.tsx
│       └── MessageInput.tsx
│
├── lib/
│   ├── supabase.ts               # Cliente de Supabase
│   ├── gemini.ts                 # Cliente de Gemini + SYSTEM_PROMPT como constante
│   └── constants.ts              # Colores, strings, config global
│
├── hooks/
│   ├── useAuth.ts                # Manejo de sesión
│   └── useConversation.ts        # Lógica de mensajes y conversación
│
├── types/
│   └── index.ts                  # Tipos globales
│
└── assets/
```

---

## Flujo de navegación

```
App abre
   ├── Sin sesión ──► onboarding ──► auth ──► (main)
   └── Con sesión ──────────────────────────► (main)
                                                │
                                        chat/index (historial)
                                                │
                               ┌────────────────┴────────────────┐
                               │                                 │
                           new.tsx                        chat/[id].tsx
                    (nueva conversación)             (conversación existente)
                               │                                 │
                               └────────────────┬────────────────┘
                                                │
                                         chat/[id].tsx
```

---

## Tipos TypeScript (`types/index.ts`)

```typescript
export type Message = {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
};

export type Conversation = {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
};
```

---

## Base de datos — Supabase

### Tablas

```sql
create table conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null default 'Nueva conversación',
  created_at  timestamptz not null default now()
);

create table messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references conversations(id) on delete cascade,
  role             text not null check (role in ('user', 'assistant')),
  content          text not null,
  created_at       timestamptz not null default now()
);
```

### RLS

```sql
alter table conversations enable row level security;
alter table messages enable row level security;

create policy "usuario ve sus conversaciones"
  on conversations for all
  using (auth.uid() = user_id);

create policy "usuario ve sus mensajes"
  on messages for all
  using (
    conversation_id in (
      select id from conversations where user_id = auth.uid()
    )
  );
```

### Índices

```sql
create index on conversations(user_id);
create index on messages(conversation_id, created_at);
```

---

## System prompt de Umbra

Va hardcodeado en `lib/gemini.ts` como `SYSTEM_PROMPT`. No modificar sin instrucción explícita.

```
Eres Umbra.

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
La persona ya tiene su respuesta. Tu trabajo es crear el espacio para que pueda verla.
```

---

## Lo que NO existe en el MVP

- Memoria entre conversaciones
- Categorías o tags en conversaciones
- Resúmenes automáticos
- IA adaptativa o personalizada por usuario
- Cualquier pantalla o feature que no esté listada arriba
