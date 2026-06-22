# AGENTS.md

## Project

**Noctumbra** — Expo/React Native app for emotional wellness and personal reflection. The AI acts as a thinking partner, not a chatbot or coach. It asks better questions rather than giving quick answers, and builds a persistent invisible memory layer from user insights across conversations.

Read `INIT.md` for full spec (DB schema, types, navigation flow, system prompt location).

---

## Stack

| Layer | Tech |
|-------|------|
| Frontend | Expo SDK 54 / React Native 0.81.5 |
| Routing | Expo Router v6 (file-based) |
| Backend/Auth/DB | Supabase |
| Session Storage | expo-secure-store |
| AI (chat) | Google Gemini 2.5 Flash — model string: `gemini-2.5-flash` |
| AI (summarize) | Google Gemini 2.5 Flash Lite — model string: `gemini-2.5-flash-lite` |
| Language | TypeScript — no exceptions |
| Package manager | pnpm (EAS CLI installed globally via npm — one exception) |

---

## Hard Rules

- **Do not install new packages.** The Expo SDK 54 dependency tree is stable. Do not touch `package.json`, `babel.config.js`, `tsconfig.json`, or `app.json`.
- **Do not use `StyleSheet.create()` with theme-dependent values.** All colors come from `useTheme()` at runtime. Build stylesheets inside the component function or use inline styles for themed values.
- **No hardcoded hex colors** anywhere in the codebase except the danger red `'#FF6B6B'` in settings.
- **Zero references to `COLORS` from `lib/constants.ts`** — that export no longer exists.
- **`SYSTEM_PROMPT` lives in `supabase/functions/chat/index.ts`.** Do not modify without explicit instruction. `lib/gemini.ts` is HTTP transport only — it does not contain the prompt.
- **No client-side auth logic.** Supabase Auth handles the full session lifecycle.
- **Code style: explicit and verbose.** No unnecessary abstractions.
- **`keyboardVerticalOffset` in `chat/[id].tsx` is intentionally hardcoded** for visual correctness on specific devices. Do not change without explicit confirmation.

---

## Architecture
app/

├── _layout.tsx               # Root layout — ThemeProvider + auth state + useNotifications

├── index.tsx                 # Redirects based on session

├── onboarding.tsx            # App intro

├── auth.tsx                  # Supabase Auth login/register (email + Google OAuth)

├── confirm.tsx               # Email confirmation screen

└── (main)/

├── _layout.tsx           # Stack: contains Tabs + settings

├── settings.tsx          # Settings screen (pushed on Stack, has swipe back)

├── (tabs)/

│   ├── _layout.tsx       # Tab bar (home + new) — visually hidden, controlled by FAB

│   ├── home.tsx          # Main screen: recent + all conversations

│   └── new.tsx           # "+" tab — creates conversation, navigates to chat/[id]

└── chat/

└── [id].tsx          # Specific conversation with AI
contexts/

└── ThemeContext.tsx          # Theme provider + useTheme() hook
lib/

├── supabase.ts               # Supabase client

├── gemini.ts                 # HTTP transport to chat Edge Function (no SYSTEM_PROMPT here)

├── theme.ts                  # DARK_THEME, LIGHT_THEME, Theme type

└── constants.ts              # Non-color constants only (COLORS removed)
hooks/

├── useAuth.ts                # Session management

├── useConversation.ts        # Message/conversation logic for active chat

└── useNotifications.ts      # Push permission request + push_token upsert in profiles
types/

└── index.ts                  # Global types (Message, Conversation)
components/

└── ui/

├── Button.tsx

└── Input.tsx
supabase/functions/

├── chat/

│   └── index.ts              # SYSTEM_PROMPT, Gemini 2.5 Flash, user_memory read, profiles upsert

├── summarize/

│   └── index.ts              # Extracts conversation memory → user_memory (Gemini 2.5 Flash Lite)

└── send-reengagement-notifications/

└── index.ts              # Push for inactive users (pg_cron trigger, 18:00 UTC daily)

---

## Navigation Flow
App opens

├── No session → onboarding → auth → confirm (if email) → (main)

└── Has session → (main)
Stack (main)

├── Tabs

│   ├── home.tsx      ← main screen

│   └── new.tsx       ← creates conversation, navigates to chat/[id]

└── settings.tsx      ← pushed on stack via router.push('/(main)/settings')
chat/[id].tsx         ← outside tab bar, inside the stack

---

## Theme System

- `lib/theme.ts` exports `DARK_THEME`, `LIGHT_THEME`, and the `Theme` type.
- `contexts/ThemeContext.tsx` provides `theme`, `themeKey`, and `toggleTheme()`.
- Theme preference is persisted in `expo-secure-store` under the key `'umbra_theme'`.
- Every component reads colors via `const { theme } = useTheme()`.

---

## DB Schema

Five tables with RLS — see `INIT.md` for full SQL.

| Table | Ownership boundary |
|-------|-------------------|
| `conversations` | `user_id = auth.uid()` |
| `messages` | via `conversation_id → conversations.user_id` |
| `usage` | rate limiting (structure: see `chat/index.ts`) |
| `profiles` | `id = auth.uid()` — stores `push_token`, `last_seen_at` |
| `user_memory` | `user_id = auth.uid()` — unique on `(user_id, type)` |

Edge Functions that use `adminClient` (service role key) bypass RLS intentionally, but **must always filter every query by the JWT-validated `user.id`**. Never query without a user filter.

---

## Edge Functions

| Function | Trigger | Responsibility |
|----------|---------|---------------|
| `chat` | Client (`lib/gemini.ts`) | SYSTEM_PROMPT, Gemini 2.5 Flash call, read `user_memory`, upsert `profiles.last_seen_at` |
| `summarize` | Client (on chat close / AppState background) | Extract memory from conversation → upsert `user_memory` via Gemini 2.5 Flash Lite |
| `send-reengagement-notifications` | pg_cron (18:00 UTC daily) | Find users with `last_seen_at > 24h`, send push via Expo Push API |

**Rate limiting note:** `lib/gemini.ts` handles `RATE_LIMIT_EXCEEDED` on the client side, but the `chat` Edge Function does not yet implement server-side rate limiting. This is a known gap — do not assume it works server-side.

---

## Known Technical Debt

- `keyboardVerticalOffset` hardcoded in `chat/[id].tsx` — intentional, device-specific visual fix.
- `google-services.json` tracked in git — repo is private, accepted as temporary debt.
- No `supabase/migrations/` applied automatically — schema was applied manually via Supabase Dashboard. Files in that folder are documentation only.
- Push notification delivery unconfirmed end-to-end — architecture complete, delivery never verified.
- Rate limiting not implemented server-side in `chat` Edge Function.
