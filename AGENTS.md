# AGENTS.md

## Project

Umbra — Expo/React Native app for personal reflection. The AI acts as a thinking partner, not a chatbot. Built with Expo SDK 54, Expo Router, Supabase, and Google Gemini.

Read `INIT.md` for full spec (DB schema, types, navigation flow, system prompt).

## Stack

| Layer | Tech |
|-------|------|
| Frontend | Expo SDK 54 / React Native |
| Routing | Expo Router (file-based) |
| Backend/Auth/DB | Supabase |
| Session Storage | expo-secure-store |
| AI | Google Gemini 2.5 Flash Lite |
| Language | TypeScript — no exceptions |

## Hard Rules

- **Do not install new packages.** The dependency tree is stable. Do not touch `package.json`, `babel.config.js`, `tsconfig.json`, or `app.json`.
- **Do not use `StyleSheet.create()` with theme-dependent values.** All colors come from `useTheme()` at runtime. Build stylesheets inside the component function or use inline styles for themed values.
- **No hardcoded hex colors** anywhere in the codebase except the danger red `'#FF6B6B'` in settings.
- **Zero references to `COLORS`** from `lib/constants.ts` after the theme refactor. That export no longer exists.
- **`SYSTEM_PROMPT`** lives as a single constant in `lib/gemini.ts`. Do not modify without explicit instruction.
- **No client-side auth logic.** Supabase Auth handles the full session lifecycle.
- **Code style:** explicit and verbose. No unnecessary abstractions.

## Architecture
app/
├── _layout.tsx               # Root layout — wraps everything in ThemeProvider + manages auth state
├── index.tsx                 # Redirects based on session
├── onboarding.tsx            # What is Umbra + enter button
├── auth.tsx                  # Supabase Auth login/register
└── (main)/
├── _layout.tsx           # Stack: contains Tabs + settings screen
├── settings.tsx          # Settings screen (pushed on Stack, has swipe back)
└── home.tsx              # Main screen: header + recent conversations + FAB
chat/
└── [id].tsx              # Specific conversation with AI
contexts/
└── ThemeContext.tsx          # Theme provider + useTheme() hook
lib/
├── supabase.ts               # Supabase client
├── gemini.ts                 # Gemini client + SYSTEM_PROMPT constant
├── theme.ts                  # DARK_THEME and LIGHT_THEME objects + Theme type
└── constants.ts              # Non-color constants only (COLORS removed)
hooks/
├── useAuth.ts                # Session management
└── useConversation.ts        # Message/conversation logic
types/index.ts                # Global types (Message, Conversation)
components/
├── ui/
│   ├── Button.tsx
│   └── Input.tsx
└── chat/
├── MessageBubble.tsx
└── MessageInput.tsx

## Navigation Flow
App opens
├── No session → onboarding → auth → (main)
└── Has session → (main)
│
Stack
├── Tabs
│   ├── home.tsx      ← main screen
│   └── + button      ← creates conversation, navigates to chat/[id]
└── settings.tsx      ← pushed on stack, router.push('/(main)/settings')
│
chat/[id].tsx

## Theme System

- `lib/theme.ts` exports `DARK_THEME`, `LIGHT_THEME`, and the `Theme` type.
- `contexts/ThemeContext.tsx` provides `theme`, `themeKey`, and `toggleTheme()`.
- Theme preference is persisted in `expo-secure-store` under the key `'umbra_theme'`.
- Every component reads colors via `const { theme } = useTheme()`.

## DB Schema

Two tables with RLS — see `INIT.md` for full SQL. `user_id` on `conversations` and `conversation_id` on `messages` are the ownership boundaries enforced by RLS.