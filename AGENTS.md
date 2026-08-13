# AGENTS.md

## Project

**Noctumbra** — Expo/React Native app for personal reflection and self-discovery. The AI acts as a thinking partner, not a chatbot or coach. It asks better questions rather than giving quick answers, and builds a persistent invisible memory layer from user insights across conversations (plus an explicit onboarding-quiz profile captured at signup).

Read `INIT.md` for full spec (DB schema, types, navigation flow, system prompt location).

---

## Stack

| Layer | Tech |
|-------|------|
| Frontend | Expo SDK 54 / React Native |
| Routing | Expo Router v6 (file-based) |
| Backend/Auth/DB | Supabase |
| Session Storage | expo-secure-store |
| AI (chat) | Google Gemini 2.5 Flash — model string via `GEMINI_MODEL` env var, defaults to `gemini-2.5-flash` |
| AI (summarize) | Google Gemini 2.5 Flash Lite — model string: `gemini-2.5-flash-lite` |
| Language | TypeScript — no exceptions |
| Package manager | pnpm (EAS CLI installed globally via npm — one exception) |

---

## Hard Rules

- **Do not install new packages.** Do not touch `package.json`, `babel.config.js`, `tsconfig.json`, or `app.json` without explicit instruction.
- **Do not use `StyleSheet.create()` with theme-dependent values.** All colors come from `useTheme()` at runtime. Build stylesheets inside the component function or use inline styles for themed values.
- **No hardcoded hex colors** anywhere in the codebase except the danger red `'#FF6B6B'` in settings. Known exception still pending fix: `app/confirm.tsx` (see Known Technical Debt).
- **Zero references to `COLORS` from `lib/constants.ts`** — that export no longer exists.
- **`SYSTEM_PROMPT` lives in `supabase/functions/chat/index.ts`.** Do not modify without explicit instruction. `lib/gemini.ts` is HTTP transport only — it does not contain the prompt.
- **`questionId` values in `app/onboarding-quiz.tsx` must match `supabase/functions/save-onboarding-profile/index.ts`.** Unknown questionIds are silently skipped server-side (not an error), so a mismatch fails silently — always update both files together.
- **No client-side auth logic beyond the session guard.** Supabase Auth handles the full session lifecycle; `app/(main)/_layout.tsx` only reads `session`/`loading` from `AuthContext` to gate navigation, it does not implement auth itself.
- **Code style: explicit and verbose.** No unnecessary abstractions.
- **`keyboardVerticalOffset` in `chat/[id].tsx` is intentionally hardcoded** for visual correctness on specific devices. Do not change without explicit confirmation.
- **Icon assets (`assets/images/icon.png`, `assets/images/adaptive-icon.png`) are generated from `noctumbra-icon.svg`, not hand-edited.** `adaptive-icon.png` must keep the crescent as a true alpha cutout (not a filled color) and keep visual content within ~60% of canvas radius (Android adaptive icon safe zone). If regenerating, redo the SVG → PNG export, don't paint directly on the raster.

---

## Architecture

```
app/
├── _layout.tsx                    # Root layout — ThemeProvider + AuthProvider + useNotifications + useAuthDeepLink
├── index.tsx                      # Redirects based on session (session ? /(main)/(tabs)/home : /onboarding)
├── onboarding.tsx                 # App intro
├── onboarding-quiz.tsx            # Post-intro quiz — answers sent to save-onboarding-profile on first auth event
├── auth.tsx                       # Supabase Auth login/register (email + Google OAuth)
├── confirm.tsx                    # Static loading screen shown while useAuthDeepLink resolves the confirmation link
└── (main)/
    ├── _layout.tsx                # Session guard (Redirect to /auth if !session, null while loading) + Stack: (tabs) + settings + chat/[id]
    ├── settings.tsx                # Settings screen (pushed on Stack, has swipe back)
    ├── (tabs)/
    │   ├── _layout.tsx            # Tab bar (home + new) — visually hidden, controlled by FAB. No guard here — protected by parent (main)/_layout.tsx
    │   ├── home.tsx                # Main screen: recent + all conversations
    │   └── new.tsx                 # "+" tab — creates conversation, navigates to chat/[id]
    └── chat/
        └── [id].tsx                 # Specific conversation with AI

contexts/
├── AuthContext.tsx                 # session, user, loading, signOut(). Flushes onboarding draft (SecureStore) to save-onboarding-profile on auth events
└── ThemeContext.tsx                 # Theme provider + useTheme() hook

lib/
├── supabase.ts                      # Supabase client
├── gemini.ts                        # HTTP transport to chat Edge Function (no SYSTEM_PROMPT here)
├── theme.ts                         # DARK_THEME, LIGHT_THEME, Theme type
└── constants.ts                     # Non-color constants only (COLORS removed)

hooks/
├── useAuth.ts                       # Thin wrapper: re-exports useAuthContext()
├── useAuthDeepLink.ts                # Listens for noctumbra://confirm links, sets session from URL fragment, redirects
├── useConversations.ts               # LIST-level: fetch recent(3)+all, createConversation, deleteConversation
├── useConversation.ts                # SINGLE-conversation: messages, sendMessage (incl. auto-title on first message)
└── useNotifications.ts               # Push permission request + push_token upsert in profiles

types/
└── index.ts                          # Global types (Message, Conversation)

components/
├── ui/
│   ├── Button.tsx
│   └── Input.tsx
└── chat/
    ├── ChatHeader.tsx                 # Title + back + long-press-to-rename
    ├── MessageBubble.tsx               # Single message render
    ├── MessageInput.tsx                # Composer, respects MAX_INPUT_LENGTH
    └── RenameModal.tsx                 # Modal for renaming a conversation

supabase/functions/
├── chat/
│   └── index.ts                       # Auth → dual rate limit → SYSTEM_PROMPT + memory → Gemini 2.5 Flash. Also handles titleOnly mode
├── save-onboarding-profile/
│   └── index.ts                        # Maps quiz answers → NL profile text → upsert user_memory (type='onboarding_profile')
├── summarize/
│   └── index.ts                        # Extracts conversation memory → user_memory (Gemini 2.5 Flash Lite)
└── send-reengagement-notifications/
    └── index.ts                        # Push for inactive users (pg_cron trigger, 18:00 UTC daily)
```

---

## Navigation Flow

```
App opens
├── No session → onboarding → onboarding-quiz → auth → confirm (if email) → (main)
└── Has session → (main), guarded at app/(main)/_layout.tsx

Stack (main)                            [session guard lives HERE — protects everything below]
├── Tabs
│   ├── home.tsx      ← main screen
│   └── new.tsx       ← creates conversation, navigates to chat/[id]
├── settings.tsx      ← pushed on stack via router.push('/(main)/settings')
└── chat/[id].tsx     ← outside tab bar, inside the stack
```

**Guard placement note:** the guard is intentionally only in `app/(main)/_layout.tsx`, not duplicated in `(tabs)/_layout.tsx`. Since `(tabs)` is nested inside the `(main)` Stack, blocking render at the parent already prevents any child (including tabs, settings, chat) from mounting without a session. Order matters inside the guard: check `loading` before `session` — `AuthContext` starts with `loading: true` and `session: null` until `getSession()` resolves, so checking `session` first false-redirects logged-in users on cold start.

---

## Theme System

- `lib/theme.ts` exports `DARK_THEME`, `LIGHT_THEME`, and the `Theme` type.
- `contexts/ThemeContext.tsx` provides `theme`, `themeKey`, and `toggleTheme()`.
- Theme preference is persisted in `expo-secure-store` under the key `'umbra_theme'` (old app name — kept intentionally so existing users don't lose their preference on rename).
- Every component reads colors via `const { theme } = useTheme()`.

---

## DB Schema

Six tables. See `INIT.md` for full SQL. `supabase/migrations/` covers `profiles`, `user_memory`, `daily_usage` — `conversations`, `messages`, and `usage` have no migration file (applied manually via Supabase Dashboard, undocumented in SQL).

| Table | Ownership boundary |
|-------|--------------------|
| `conversations` | `user_id = auth.uid()` |
| `messages` | via `conversation_id → conversations.user_id` |
| `usage` | per-user daily rate limit (`user_id`, `date`, `count`) — no migration file |
| `daily_usage` | global daily ceiling, single row per date, incremented via `increment_daily_usage()` RPC (security definer) |
| `profiles` | `id = auth.uid()` — stores `push_token`, `last_seen_at` |
| `user_memory` | `user_id = auth.uid()` — unique on `(user_id, type)`. `type` CHECK constraint: `pattern`, `tension`, `topic`, `onboarding_profile` |

Edge Functions that use `adminClient` (service role key) bypass RLS intentionally, but **must always filter every query by the JWT-validated `user.id`**. Never query without a user filter.

---

## Edge Functions

| Function | Trigger | Responsibility |
|----------|---------|-----------------|
| `chat` | Client (`lib/gemini.ts`) | Auth check → per-user rate limit (`usage`, 50 msg/day, fail-open) → global rate limit (`daily_usage` via `increment_daily_usage()`, 550 msg/day across all users, fail-open) → SYSTEM_PROMPT + memory (onboarding profile + inferred insights) → Gemini 2.5 Flash call → upsert `profiles.last_seen_at`. Also handles `titleOnly` mode (short title generation) — **counts against both rate limits, same as full chat**, no exemption. |
| `save-onboarding-profile` | Client (`AuthContext`, flushed on auth events from a SecureStore draft) | Maps quiz answers (`choice_intensity` / `single_select`) to natural-language profile text via server-side wording maps, upserts into `user_memory` (`type='onboarding_profile'`). Unknown `questionId`s are silently skipped. |
| `summarize` | Client (on chat close / AppState background) | Receives `conversationId` only (not `history`). Validates ownership against `conversations.user_id` (403 if mismatch). Reconstructs history server-side from `messages`. Skips summarization if conversation has fewer than 4 messages. Extracts memory → upsert `user_memory` via Gemini 2.5 Flash Lite. |
| `send-reengagement-notifications` | pg_cron (18:00 UTC daily) | Requires `x-cron-secret` header matching `CRON_SECRET` env secret (401 if missing/wrong). Finds users with `last_seen_at > 24h`, sends push via Expo Push API. |

**Rate limiting — two independent layers, both fail-open:**
1. Per-user: `usage` table, 50 messages/day/user.
2. Global: `daily_usage` table + `increment_daily_usage()` RPC, 550 messages/day across all users — sized against a bottom-up cost estimate (system prompt + growing history at `gemini-2.5-flash` pricing) that puts the real sustainable ceiling for the target budget around 350–370/day; 550 is a deliberate conservative buffer above that, not the actual budget number.

---

## Known Technical Debt

- `keyboardVerticalOffset` hardcoded in `chat/[id].tsx` — intentional, device-specific visual fix.
- `google-services.json` tracked in git — repo is private, accepted as temporary debt.
- `supabase/migrations/` covers `profiles`, `user_memory`, `daily_usage` only — `conversations`, `messages`, and `usage` were applied manually via Supabase Dashboard and have no SQL migration file.
- Push notification delivery to a physical device has never been directly confirmed. The `send-reengagement-notifications` cron protection (`x-cron-secret`) and the Expo Push API call were verified to return `status: ok`, but that alone does not guarantee delivery — treat as unconfirmed until seen on a device.
- `app/confirm.tsx` has hardcoded hex colors (`#534AB7`, `#0D1117`, `#A09DC0`) instead of `useTheme()` — violates the no-hardcoded-color rule. Pending fix.
- SecureStore theme preference key is still `'umbra_theme'` (old app name) — kept intentionally to avoid resetting existing users' theme preference on rename.
- `usage` table has no migration file (see above) despite being actively used in `chat/index.ts` for per-user rate limiting.
