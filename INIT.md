# Noctumbra — INIT

## Qué es este proyecto

Noctumbra es una app móvil de reflexión personal. La IA actúa como compañero de pensamiento — ayuda al usuario a descubrir sus propias respuestas conectando ideas de forma no lineal. No es un chatbot genérico ni un coach motivacional. Hace mejores preguntas en lugar de dar respuestas rápidas, y combina dos fuentes de contexto: lo que el usuario declaró explícitamente en un quiz de onboarding, y los insights que la IA va infiriendo automáticamente de conversaciones anteriores.

---

## Reglas que siempre debés seguir

- Respetar estrictamente la estructura de carpetas definida abajo.
- Todo el código en TypeScript. Sin excepciones.
- No agregar dependencias nuevas sin instrucción explícita. El árbol de Expo SDK 54 es frágil — cualquier paquete mal versionado rompe todo.
- No inventar lógica de auth. Supabase Auth maneja todo el ciclo de sesión; lo único que hace el cliente es leer `session`/`loading` desde `AuthContext` para decidir a dónde navegar.
- No agregar validaciones redundantes en el cliente para lo que ya cubre RLS.
- El modelo de Gemini se configura vía `GEMINI_MODEL` (env var) dentro de la Edge Function `chat`. `lib/gemini.ts` es solo transporte HTTP.
- Código explícito y verboso. Sin abstracciones innecesarias.
- Todos los colores vienen de `useTheme()`. Ningún color hardcodeado salvo `'#FF6B6B'` (rojo de peligro en settings) — excepción pendiente de corregir: `app/confirm.tsx`.
- `keyboardVerticalOffset` en `chat/[id].tsx` está hardcodeado intencionalmente. No modificar sin instrucción explícita.
- Si agregás o renombrás una pregunta en `app/onboarding-quiz.tsx`, actualizá también `supabase/functions/save-onboarding-profile/index.ts` — los `questionId` deben matchear entre ambos o la respuesta se descarta en silencio.

---

## Stack

| Capa | Tecnología |
|------|-----------|
| Frontend | Expo SDK 54 / React Native |
| Routing | Expo Router v6 (file-based) |
| Backend / Auth / DB | Supabase |
| Almacenamiento de sesión | expo-secure-store |
| IA (chat) | Google Gemini 2.5 Flash (env var `GEMINI_MODEL`, default `gemini-2.5-flash`) |
| IA (summarize) | Google Gemini 2.5 Flash Lite (`gemini-2.5-flash-lite`) |
| Lenguaje | TypeScript |
| Package manager | pnpm (EAS CLI: excepción global vía npm) |

---

## Pantallas

1. **Onboarding** `app/onboarding.tsx` — Presentación de Noctumbra + botón de entrar.
2. **Onboarding Quiz** `app/onboarding-quiz.tsx` — Preguntas de `choice_intensity` y `single_select`; se guardan como borrador en SecureStore y se envían a `save-onboarding-profile` recién cuando hay sesión (auth event).
3. **Auth** `app/auth.tsx` — Login y registro (email + Google OAuth).
4. **Confirm** `app/confirm.tsx` — Pantalla de loading estática; el trabajo real (leer el link, setSession, redirigir) lo hace `useAuthDeepLink` desde el layout raíz, no esta pantalla.
5. **Home** `app/(main)/(tabs)/home.tsx` — Conversaciones recientes + todas + FAB para nueva conversación.
6. **New** `app/(main)/(tabs)/new.tsx` — Tab "+" que crea nueva conversación y navega a chat.
7. **Chat** `app/(main)/chat/[id].tsx` — Conversación específica con la IA.
8. **Settings** `app/(main)/settings.tsx` — Tema claro/oscuro + opciones de cuenta.

---

## Estructura de carpetas

```
noctumbra/
├── app/
│   ├── _layout.tsx                # Root layout — ThemeProvider + AuthProvider + useNotifications + useAuthDeepLink
│   ├── index.tsx                  # Redirige según si hay sesión o no
│   ├── onboarding.tsx             # Presentación de la app
│   ├── onboarding-quiz.tsx        # Quiz de preferencias, guarda borrador en SecureStore
│   ├── auth.tsx                   # Login/registro (email + Google OAuth)
│   ├── confirm.tsx                # Pantalla de loading — la lógica real vive en useAuthDeepLink
│   └── (main)/
│       ├── _layout.tsx            # Guard de sesión (Redirect a /auth si !session) + Stack: Tabs + settings
│       ├── settings.tsx           # Configuración (pushed en stack, tiene swipe back)
│       ├── (tabs)/
│       │   ├── _layout.tsx        # Tab bar (home + new) — sin guard propio, protegido por el padre
│       │   ├── home.tsx           # Pantalla principal: conversaciones recientes + todas
│       │   └── new.tsx            # Tab "+" — crea conversación y navega a chat/[id]
│       └── chat/
│           └── [id].tsx           # Conversación específica con la IA
│
├── contexts/
│   ├── AuthContext.tsx            # session, user, loading, signOut(). Flushea el borrador de onboarding al backend
│   └── ThemeContext.tsx           # ThemeProvider + useTheme()
│
├── components/
│   ├── ui/
│   │   ├── Button.tsx
│   │   └── Input.tsx
│   └── chat/
│       ├── ChatHeader.tsx         # Título + volver + long-press para renombrar
│       ├── MessageBubble.tsx      # Render de un mensaje
│       ├── MessageInput.tsx       # Composer, respeta MAX_INPUT_LENGTH
│       └── RenameModal.tsx        # Modal para renombrar conversación
│
├── lib/
│   ├── supabase.ts                # Cliente de Supabase
│   ├── gemini.ts                  # Transporte HTTP hacia la Edge Function chat (sin SYSTEM_PROMPT)
│   ├── theme.ts                   # DARK_THEME, LIGHT_THEME, Theme type
│   └── constants.ts               # Constantes no-color (COLORS fue removido)
│
├── hooks/
│   ├── useAuth.ts                 # Wrapper delgado sobre useAuthContext()
│   ├── useAuthDeepLink.ts         # Escucha noctumbra://confirm, setea sesión desde el fragment de la URL
│   ├── useConversations.ts        # Nivel LISTA: fetch recientes(3)+todas, create, delete
│   ├── useConversation.ts         # Nivel CONVERSACIÓN ACTIVA: mensajes, sendMessage (incluye auto-título)
│   └── useNotifications.ts        # Permisos push + upsert de push_token en profiles
│
├── types/
│   └── index.ts                   # Tipos globales
│
├── supabase/
│   ├── migrations/                # SQL documentación — cubre profiles, user_memory, daily_usage (conversations/messages/usage NO tienen migración)
│   └── functions/
│       ├── chat/
│       │   └── index.ts           # Auth → rate limit doble → SYSTEM_PROMPT + memoria → Gemini 2.5 Flash
│       ├── save-onboarding-profile/
│       │   └── index.ts           # Mapea respuestas del quiz → texto NL → upsert user_memory
│       ├── summarize/
│       │   └── index.ts           # Extrae memoria al cerrar conversación → user_memory
│       └── send-reengagement-notifications/
│           └── index.ts           # Push notifications de reenganche (pg_cron 18:00 UTC diario)
│
└── assets/
    └── images/
        ├── icon.png                # Fallback plano (iOS/web) — a sangre completa, esquinas SIN redondear en el archivo
        └── adaptive-icon.png       # Foreground de Android — fondo 100% transparente, contenido dentro de zona segura (~60% radio), luna = agujero alpha real (no color pintado). Generado desde noctumbra-icon.svg
```

---

## Sistema de temas

- `lib/theme.ts` exporta `DARK_THEME`, `LIGHT_THEME` y el tipo `Theme`.
- `contexts/ThemeContext.tsx` provee `theme`, `themeKey` y `toggleTheme()`.
- La preferencia se persiste en `expo-secure-store` con la clave `'umbra_theme'` (nombre viejo de la app, mantenido a propósito para no resetear la preferencia de usuarios existentes).
- Default: `'dark'`.

---

## Flujo de navegación

```
App abre
├── Sin sesión → onboarding → onboarding-quiz → auth → confirm (si email) → (main)
└── Con sesión → (main), guardado en app/(main)/_layout.tsx

Stack (main)                          [el guard de sesión vive ACÁ — protege todo lo de abajo]
├── Tabs
│   ├── home          ← pantalla principal
│   └── new            ← crea conversación y navega a chat/[id]
├── settings           ← router.push('/(main)/settings'), tiene swipe back
└── chat/[id].tsx       ← fuera del tab bar, dentro del stack
```

**Por qué el guard está solo en un lugar:** `(tabs)` está anidado dentro del Stack de `(main)`. Si `(main)/_layout.tsx` no renderiza a sus hijos sin sesión, `(tabs)` ni siquiera llega a montarse — duplicarlo en `(tabs)/_layout.tsx` sería redundante. Dentro del guard, el orden importa: primero se chequea `loading`, después `session` — `AuthContext` arranca en `loading: true` y `session: null` hasta que `getSession()` resuelve, así que chequear `session` primero mandaría a `/auth` a usuarios logueados que abren la app en frío.

---

## SYSTEM_PROMPT

Vive hardcodeado en `supabase/functions/chat/index.ts`. **No modificar sin instrucción explícita.**
`lib/gemini.ts` es solo transporte HTTP — no contiene el prompt.

Se le inyecta memoria en dos niveles de confianza antes de cada llamada a Gemini:
1. **Onboarding**: lo que el usuario declaró explícitamente en el quiz (`user_memory.type = 'onboarding_profile'`), siempre incluido si existe.
2. **Insights inferidos**: hasta 9 registros de `user_memory` (tipos `pattern`, `tension`, `topic`) generados por la función `summarize` de conversaciones anteriores.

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

-- Rate limiting GLOBAL: techo agregado cross-usuario, 550 mensajes/día, fail-open
-- Sin RLS habilitado directo — deny-all, solo se accede vía increment_daily_usage() (security definer)
create table daily_usage (
  date  date primary key,
  count integer not null default 0
);

create or replace function increment_daily_usage()
returns integer
language plpgsql
security definer
as $$
declare
  new_count integer;
begin
  insert into daily_usage (date, count)
  values (current_date, 1)
  on conflict (date)
  do update set count = daily_usage.count + 1
  returning count into new_count;

  return new_count;
end;
$$;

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

-- CHECK constraint agregada a mano el 13/08/2026 después de descubrir que
-- save-onboarding-profile necesitaba el tipo 'onboarding_profile' y la
-- constraint original (también manual, sin documentar) no lo permitía —
-- causaba fallos silenciosos de upsert (Postgres error 23514).
alter table user_memory add constraint user_memory_type_check
  check (type = any (array['pattern'::text, 'tension'::text, 'topic'::text, 'onboarding_profile'::text]));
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

alter table daily_usage enable row level security;
-- Deny-all intencional: sin policies, solo accesible vía increment_daily_usage() (security definer)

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
|---------|---------|------------------|
| `chat` | Cliente (`lib/gemini.ts`) | Auth → rate limit por usuario (`usage`, 50 msj/día, fail-open) → rate limit global (`daily_usage` vía `increment_daily_usage()`, 550 msj/día entre todos los usuarios, fail-open) → SYSTEM_PROMPT + memoria (perfil de onboarding + insights inferidos), Gemini 2.5 Flash, upsert `profiles.last_seen_at`. También maneja modo `titleOnly` (genera título corto) — **cuenta contra los dos límites igual que el chat normal**, sin excepción. |
| `save-onboarding-profile` | Cliente (`AuthContext`, flusheado desde un borrador en SecureStore en cada auth event) | Mapea respuestas del quiz (`choice_intensity` / `single_select`) a texto en lenguaje natural vía diccionarios server-side, upsert en `user_memory` (`type='onboarding_profile'`). `questionId`s desconocidos se ignoran en silencio. |
| `summarize` | Cliente (al cerrar chat / AppState background) | Recibe solo `conversationId` (no `history`). Valida ownership contra `conversations.user_id` (403 si no coincide). Reconstruye el historial server-side desde `messages`. Si la conversación tiene menos de 4 mensajes, no sumariza. Extrae memoria → upsert `user_memory` vía Gemini 2.5 Flash Lite. |
| `send-reengagement-notifications` | pg_cron (18:00 UTC diario) | Requiere header `x-cron-secret` que coincida con el secret `CRON_SECRET` (401 si falta o no coincide). Busca usuarios con `last_seen_at > 24h`, envía push vía Expo Push API. |

---

## Features implementados

- ✅ Auth: email + Google OAuth
- ✅ Guard de sesión (`app/(main)/_layout.tsx`) — bloquea navegación directa a rutas protegidas sin sesión válida
- ✅ Deep link de confirmación de email (`noctumbra://confirm`) verificado contra el allowlist de Supabase
- ✅ SMTP con Resend probado end-to-end (mail real, entrega confirmada)
- ✅ Quiz de onboarding → perfil en lenguaje natural guardado en `user_memory`
- ✅ Conversaciones con Gemini 2.5 Flash
- ✅ Títulos autogenerados por IA (en primer mensaje)
- ✅ Historial de conversaciones
- ✅ Memoria persistente entre conversaciones (onboarding + insights inferidos)
- ✅ Dark/light theme
- ✅ Rate limiting server-side de dos capas: 50/día por usuario + 550/día global, ambas fail-open, `titleOnly` incluido
- ✅ Push notifications: arquitectura completa implementada (tabla `profiles`, hook `useNotifications`, Edge Function, cron job). Entrega end-to-end sin confirmar en dispositivo físico.
- ✅ Íconos de app (adaptive icon Android + fallback) corregidos: zona segura respetada, luna como agujero alpha real

---

## Deuda técnica conocida

- ❌ Push notifications: entrega end-to-end a un dispositivo físico nunca fue confirmada directamente. La protección del cron (`x-cron-secret`) y la llamada a Expo Push API devuelven `status: ok`, pero eso no garantiza que la notificación llegue — tratar como sin confirmar hasta verla en un dispositivo real.
- ⚠️ `supabase/migrations/` solo documenta `profiles`, `user_memory` y `daily_usage` — `conversations`, `messages` y `usage` no tienen archivo de migración. El schema real se aplicó manualmente vía Supabase Dashboard.
- ⚠️ `keyboardVerticalOffset` hardcodeado en `chat/[id].tsx`. Valor intencional por visual correctness en dispositivos específicos. No tocar.
- ❌ `app/confirm.tsx` tiene colores hardcodeados (`#534AB7`, `#0D1117`, `#A09DC0`) en vez de `useTheme()` — viola la regla de "todos los colores vienen de useTheme()". Pendiente de fix.
- ⚠️ `google-services.json` trackeado en git. Repo privado — deuda aceptada temporalmente.
- ⚠️ La clave de SecureStore para el tema sigue siendo `'umbra_theme'` (nombre viejo de la app) — se mantiene a propósito para no resetear la preferencia de tema de usuarios existentes.
- ⚠️ Techo global de 550 msj/día es un buffer conservador, no el número real de presupuesto — el sustentable real para el budget objetivo ronda 350–370/día. Discrepancia reconocida, no resuelta.

---

## Pendiente (no-código)

- Privacy Policy — escribir y publicar en `gruiz.dev`.
- Data Safety form en Google Play Console.
- Submit a review de Google Play (timeline puede extenderse 1-2 semanas para cuentas nuevas manejando datos personales).
