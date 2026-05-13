# Umbra — INIT

## Qué es este proyecto

Umbra es una app móvil de reflexión personal. La IA actúa como compañero de pensamiento — ayuda al usuario a ver sus propios pensamientos con más claridad. No es un chatbot genérico ni un coach motivacional.

---

## Reglas que siempre debés seguir

- Respetar estrictamente la estructura de carpetas definida abajo.
- Todo el código en TypeScript. Sin excepciones.
- No agregar dependencias nuevas. El árbol de Expo SDK 54 es frágil — cualquier paquete mal versionado rompe todo.
- No inventar lógica de auth. Supabase Auth maneja todo el ciclo de sesión.
- No agregar validaciones redundantes en el cliente para lo que ya cubre RLS.
- El modelo de Gemini va en una sola constante en `lib/gemini.ts`, fácilmente intercambiable.
- Código explícito y verboso. Sin abstracciones innecesarias.
- Todos los colores vienen de `useTheme()`. Ningún color hardcodeado salvo `'#FF6B6B'` (rojo de peligro en settings).

---

## Stack

| Capa | Tecnología |
|------|-----------|
| Frontend | Expo SDK 54 / React Native |
| Routing | Expo Router (file-based) |
| Backend / Auth / DB | Supabase |
| Almacenamiento de sesión | expo-secure-store |
| IA | Google Gemini 2.5 Flash Lite |
| Lenguaje | TypeScript |

---

## Pantallas

1. **Onboarding** `app/onboarding.tsx` — Qué es Umbra + botón de entrar.
2. **Auth** `app/auth.tsx` — Login y registro con Supabase Auth.
3. **Home** `app/(main)/home.tsx` — Header + conversaciones recientes (top 5) + FAB para nueva conversación.
4. **Chat** `app/(main)/chat/[id].tsx` — Conversación específica con la IA.
5. **Settings** `app/(main)/settings.tsx` — Tema claro/oscuro + opciones de cuenta.

---

## Estructura de carpetas
umbra/
├── app/
│   ├── _layout.tsx               # Root layout, ThemeProvider + auth state
│   ├── index.tsx                 # Redirige según si hay sesión o no
│   ├── onboarding.tsx
│   ├── auth.tsx
│   └── (main)/
│       ├── _layout.tsx           # Stack que contiene Tabs + settings
│       ├── settings.tsx          # Configuración (pushed en stack)
│       ├── home.tsx              # Pantalla principal
│       └── chat/
│           └── [id].tsx          # Conversación específica
│
├── contexts/
│   └── ThemeContext.tsx          # ThemeProvider + useTheme()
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
│   ├── gemini.ts                 # Cliente de Gemini + SYSTEM_PROMPT
│   ├── theme.ts                  # DARK_THEME, LIGHT_THEME, Theme type
│   └── constants.ts              # Constantes no-color (COLORS fue removido)
│
├── hooks/
│   ├── useAuth.ts                # Manejo de sesión
│   └── useConversation.ts        # Lógica de mensajes y conversación
│
├── types/
│   └── index.ts                  # Tipos globales
│
└── assets/

---

## Sistema de temas

- `lib/theme.ts` exporta `DARK_THEME`, `LIGHT_THEME` y el tipo `Theme`.
- `contexts/ThemeContext.tsx` provee `theme`, `themeKey` y `toggleTheme()`.
- La preferencia se persiste en `expo-secure-store` con la clave `'umbra_theme'`.
- Default: `'dark'`.

---

## Flujo de navegación
App abre
├── Sin sesión → onboarding → auth → (main)
└── Con sesión → (main)
│
Stack
├── Tabs
│   ├── home          ← pantalla principal
│   └── + (FAB)       ← crea conversación y navega a chat/[id]
└── settings          ← router.push, tiene swipe back
│
chat/[id].tsx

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

---

## Lo que NO existe todavía

- Memoria entre conversaciones
- Títulos autogenerados por IA
- Categorías o tags en conversaciones
- Resúmenes automáticos
- Búsqueda semántica / embeddings
- Modo voz
- Mood tracking