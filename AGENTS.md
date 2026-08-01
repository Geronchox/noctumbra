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
| `chat` | Client (`lib/gemini.ts`) | Auth check → server-side rate limit (50 msg/day/user, fail-open, table `usage`) → SYSTEM_PROMPT, Gemini 2.5 Flash call, read `user_memory`, upsert `profiles.last_seen_at` |
| `summarize` | Client (on chat close / AppState background) | Receives `conversationId` only (not `history`). Validates ownership against `conversations.user_id` (403 if mismatch). Reconstructs history server-side from `messages`. Skips summarization if conversation has fewer than 4 messages. Extracts memory → upsert `user_memory` via Gemini 2.5 Flash Lite |
| `send-reengagement-notifications` | pg_cron (18:00 UTC daily) | Requires `x-cron-secret` header matching `CRON_SECRET` env secret (401 if missing/wrong). Finds users with `last_seen_at > 24h`, sends push via Expo Push API |

**Rate limiting:** implemented server-side in `chat`, per-user, 50 messages/day, fail-open (if the check itself errors, the request is not blocked). Uses the `usage` table (`user_id`, `date`, `count`). A separate *global* daily ceiling across all users (to cap aggregate Gemini API spend) is designed but NOT implemented — do not assume it exists.

---

## Known Technical Debt

- `keyboardVerticalOffset` hardcoded in `chat/[id].tsx` — intentional, device-specific visual fix.
- `google-services.json` tracked in git — repo is private, accepted as temporary debt.
- No `supabase/migrations/` applied automatically — schema was applied manually via Supabase Dashboard. Files in that folder are documentation only (and currently only cover `profiles` and `user_memory` — `usage`, `conversations`, and `messages` have no migration file).
- Push notification delivery to a physical device has never been directly confirmed. The `send-reengagement-notifications` cron protection (`x-cron-secret`) and the Expo Push API call were verified to return `status: ok`, but that alone does not guarantee delivery — treat as unconfirmed until seen on a device.
- Global daily message ceiling (aggregate cap across all users, separate from the per-user 50/day limit) is designed but not implemented.
- `app/confirm.tsx` has hardcoded hex colors (`#534AB7`, `#0D1117`, `#A09DC0`) instead of `useTheme()` — violates the no-hardcoded-color rule. Pending fix.
- SecureStore theme preference key is still `'umbra_theme'` (old app name) — kept intentionally to avoid resetting existing users' theme preference on rename.
