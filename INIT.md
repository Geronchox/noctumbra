# Noctumbra — INIT

## Qué es este proyecto

Noctumbra es una app móvil de bienestar emocional y reflexión personal. La IA actúa como compañero de pensamiento — ayuda al usuario a descubrir sus propias respuestas conectando ideas de forma no lineal. No es un chatbot genérico ni un coach motivacional. Hace mejores preguntas en lugar de dar respuestas rápidas, y extrae insights del usuario automáticamente para construir una capa de memoria persistente.

---

## Reglas que siempre debés seguir

- Respetar estrictamente la estructura de carpetas definida abajo.
- Todo el código en TypeScript. Sin excepciones.
- No agregar dependencias nuevas. El árbol de Expo SDK 54 es frágil — cualquier paquete mal versionado rompe todo.
- No inventar lógica de auth. Supabase Auth maneja todo el ciclo de sesión.
- No agregar validaciones redundantes en el cliente para lo que ya cubre RLS.
- El modelo de Gemini se configura dentro de cada Edge Function. `lib/gemini.ts` es solo transporte HTTP.
- Código explícito y verboso. Sin abstracciones innecesarias.
- Todos los colores vienen de `useTheme()`. Ningún color hardcodeado salvo `'#FF6B6B'` (rojo de peligro en settings).
- `keyboardVerticalOffset` en `chat/[id].tsx` está hardcodeado intencionalmente. No modificar sin instrucción explícita.

---

## Stack

| Capa | Tecnología |
|------|-----------|
| Frontend | Expo SDK 54 / React Native 0.81.5 |
| Routing | Expo Router v6 (file-based) |
| Backend / Auth / DB | Supabase |
| Almacenamiento de sesión | expo-secure-store |
| IA (chat) | Google Gemini 2.5 Flash (`gemini-2.5-flash`) |
| IA (summarize) | Google Gemini 2.5 Flash Lite (`gemini-2.5-flash-lite`) |
| Lenguaje | TypeScript |
| Package manager | pnpm (EAS CLI: excepción global vía npm) |

---

## Pantallas

1. **Onboarding** `app/onboarding.tsx` — Presentación de Noctumbra + botón de entrar.
2. **Auth** `app/auth.tsx` — Login y registro (email + Google OAuth).
3. **Confirm** `app/confirm.tsx` — Confirmación de email post-registro.
4. **Home** `app/(main)/(tabs)/home.tsx` — Conversaciones recientes + todas + FAB para nueva conversación.
5. **New** `app/(main)/(tabs)/new.tsx` — Tab "+" que crea nueva conversación y navega a chat.
6. **Chat** `app/(main)/chat/[id].tsx` — Conversación específica con la IA.
7. **Settings** `app/(main)/settings.tsx` — Tema claro/oscuro + opciones de cuenta.

---

## Estructura de carpetas
noctumbra/

├── app/

│   ├── _layout.tsx               # Root layout — ThemeProvider + auth state + useNotifications

│   ├── index.tsx                 # Redirige según si hay sesión o no

│   ├── onboarding.tsx            # Presentación de la app

│   ├── auth.tsx                  # Login/registro (email + Google OAuth)

│   ├── confirm.tsx               # Confirmación de email

│   └── (main)/

│       ├── _layout.tsx           # Stack que contiene Tabs + settings

│       ├── settings.tsx          # Configuración (pushed en stack, tiene swipe back)

│       ├── (tabs)/

│       │   ├── _layout.tsx       # Tab bar (home + new) — tabs ocultos visualmente, controlados por FAB

│       │   ├── home.tsx          # Pantalla principal: conversaciones recientes + todas

│       │   └── new.tsx           # Tab "+" — crea conversación y navega a chat/[id]

│       └── chat/

│           └── [id].tsx          # Conversación específica con la IA

│

├── contexts/

│   └── ThemeContext.tsx          # ThemeProvider + useTheme()

│

├── components/

│   └── ui/

│       ├── Button.tsx

│       └── Input.tsx

│

├── lib/

│   ├── supabase.ts               # Cliente de Supabase

│   ├── gemini.ts                 # Transporte HTTP hacia la Edge Function chat (sin SYSTEM_PROMPT)

│   ├── theme.ts                  # DARK_THEME, LIGHT_THEME, Theme type

│   └── constants.ts              # Constantes no-color (COLORS fue removido)

│

├── hooks/

│   ├── useAuth.ts                # Manejo de sesión

│   ├── useConversation.ts        # Lógica de mensajes y conversación activa

│   └── useNotifications.ts      # Permisos push + upsert de push_token en profiles

│

├── types/

│   └── index.ts                  # Tipos globales

│

├── supabase/

│   ├── migrations/               # SQL documentación del schema (aplicado manualmente en Dashboard)

│   └── functions/

│       ├── chat/

│       │   └── index.ts          # SYSTEM_PROMPT, Gemini 2.5 Flash, lectura user_memory, upsert profiles

│       ├── summarize/

│       │   └── index.ts          # Extrae memoria al cerrar conversación → user_memory

│       └── send-reengagement-notifications/

│           └── index.ts          # Push notifications de reenganche (pg_cron 18:00 UTC diario)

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

├── Sin sesión → onboarding → auth → confirm (si email) → (main)

└── Con sesión → (main)
Stack (main)

├── Tabs

│   ├── home          ← pantalla principal

│   └── new           ← crea conversación y navega a chat/[id]

└── settings          ← router.push('/(main)/settings'), tiene swipe back
chat/[id].tsx         ← fuera del tab bar, dentro del stack

---

## SYSTEM_PROMPT

Vive hardcodeado en `supabase/functions/chat/index.ts`. **No modificar sin instrucción explícita.**
`lib/gemini.ts` es solo transporte HTTP — no contiene el prompt.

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
-- Conversaciones del usuario
create table conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null default 'Nueva conversación',
  created_at  timestamptz not null default now()
);

-- Mensajes de cada conversación
create table messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references conversations(id) on delete cascade,
  role             text not null check (role in ('user', 'assistant')),
  content          text not null,
  created_at       timestamptz not null default now()
);

-- Rate limiting por usuario: 50 mensajes/día, fail-open
create table usage (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references auth.users(id) on delete cascade,
  date     date not null,
  count    integer not null default 0,
  unique (user_id, date)
);

-- Perfil de usuario: push token y última sesión
create table profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  push_token   text,
  last_seen_at timestamptz
);

-- Memoria persistente entre conversaciones
create table user_memory (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  type       text not null,
  content    text not null,
  updated_at timestamptz not null default now(),
  unique (user_id, type)
);
```

### RLS

```sql
alter table conversations enable row level security;
create policy "usuario ve sus conversaciones"
  on conversations for all
  using (auth.uid() = user_id);

alter table messages enable row level security;
create policy "usuario ve sus mensajes"
  on messages for all
  using (
    conversation_id in (
      select id from conversations where user_id = auth.uid()
    )
  );

alter table profiles enable row level security;
create policy "usuario ve su perfil"
  on profiles for all
  using (auth.uid() = id);

alter table user_memory enable row level security;
create policy "usuario ve su memoria"
  on user_memory for all
  using (auth.uid() = user_id);

-- Necesario para Edge Functions que usan adminClient (service_role)
grant all on profiles to service_role;
grant all on user_memory to service_role;
```

### Índices

```sql
create index on conversations(user_id);
create index on messages(conversation_id, created_at);
create index on user_memory(user_id, type);
```

---

## Edge Functions

| Función | Trigger | Responsabilidad |
|---------|---------|----------------|
| `chat` | Cliente (`lib/gemini.ts`) | Auth → rate limit server-side (50 msj/día/usuario, fail-open, tabla `usage`) → SYSTEM_PROMPT, Gemini 2.5 Flash, lectura `user_memory`, upsert `profiles.last_seen_at` |
| `summarize` | Cliente (al cerrar chat / AppState background) | Recibe solo `conversationId` (no `history`). Valida ownership contra `conversations.user_id` (403 si no coincide). Reconstruye el historial server-side desde `messages`. Si la conversación tiene menos de 4 mensajes, no sumariza. Extrae memoria → upsert `user_memory` vía Gemini 2.5 Flash Lite |
| `send-reengagement-notifications` | pg_cron (18:00 UTC diario) | Requiere header `x-cron-secret` que coincida con el secret `CRON_SECRET` (401 si falta o no coincide). Busca usuarios con `last_seen_at > 24h`, envía push vía Expo Push API |

---

## Features implementados

- ✅ Auth: email + Google OAuth (Android confirmado)
- ✅ Conversaciones con Gemini 2.5 Flash
- ✅ Títulos autogenerados por IA (en primer mensaje)
- ✅ Historial de conversaciones
- ✅ Memoria persistente entre conversaciones (`user_memory`)
- ✅ Dark/light theme
- ✅ Rate limiting server-side: 50 mensajes/día por usuario, fail-open (tabla `usage`)
- ✅ Push notifications: arquitectura completa implementada (tabla `profiles`, hook `useNotifications`, Edge Function, cron job). Entrega end-to-end sin confirmar.

---

## Deuda técnica conocida

- ❌ Push notifications: entrega end-to-end a un dispositivo físico nunca fue confirmada directamente. La protección del cron (`x-cron-secret`) y la llamada a Expo Push API devuelven `status: ok`, pero eso no garantiza que la notificación llegue — tratar como sin confirmar hasta verla en un dispositivo real. Hipótesis sin probar: usar `firebase-adminsdk-fbsvc` en Expo en lugar de la service account manual `expo-push`.
- ⚠️ Rate limiting per-user (50/día) SÍ está implementado en `chat`. Lo que falta es un techo AGREGADO cross-usuario (global daily message ceiling) para proteger el gasto total de API — diseñado pero no implementado.
- ⚠️ `google-services.json` trackeado en git. Repo privado — deuda aceptada temporalmente.
- ⚠️ `keyboardVerticalOffset` hardcodeado en `chat/[id].tsx`. Valor intencional por visual correctness en dispositivos específicos. No tocar.
- ⚠️ `supabase/migrations/` solo documenta `profiles` y `user_memory` — `usage`, `conversations` y `messages` no tienen archivo de migración. El schema real se aplicó manualmente vía Supabase Dashboard.
- ❌ `app/confirm.tsx` tiene colores hardcodeados (`#534AB7`, `#0D1117`, `#A09DC0`) en vez de `useTheme()` — viola la regla de "todos los colores vienen de useTheme()". Pendiente de fix (próximo en la lista de tareas).
- ⚠️ Splash screen (`app.json` → `splash.backgroundColor`) está en `#F7F5FF` (claro) mientras que `android.backgroundColor` es `#0D1117` (oscuro) — inconsistencia sin confirmar si es intencional.
- ⚠️ La clave de SecureStore para el tema sigue siendo `'umbra_theme'` (nombre viejo de la app) — se mantiene a propósito para no resetear la preferencia de tema de usuarios existentes.
