# AGENTS.md

## Project

Umbra — Expo/React Native mobile app for personal reflection. AI acts as a mirror, not a chatbot.

Read `INIT.md` for the full spec (screens, DB schema, system prompt, navigation flow).

## Stack

| Layer | Tech |
|-------|------|
| Frontend | Expo / React Native |
| Routing | Expo Router (file-based) |
| Backend/Auth/DB | Supabase |
| AI | Google Gemini 2.5 Flash or Flash-Lite |
| Language | TypeScript — no exceptions |

## Hard Rules

- **MVP scope only.** If it's not in `INIT.md`, it doesn't exist yet. No memory between conversations, no categories/tags, no auto-summaries, no adaptive AI, no extra screens.
- **Strict folder structure.** Do not create files outside the paths defined in `INIT.md`.
- **No client-side auth logic.** Supabase Auth handles the full session lifecycle. Do not add redundant auth validation.
- **No redundant client-side validation** for what Supabase RLS already covers.
- **`SYSTEM_PROMPT`** lives as a single constant in `lib/gemini.ts`. Do not modify without explicit instruction.
- **Code style:** explicit and verbose. No unnecessary abstractions.

## Architecture

```
app/                          # Expo Router file-based routes
├── _layout.tsx               # Root layout — manages auth state
├── index.tsx                 # Redirects based on session
├── onboarding.tsx            # Screen 1: what is Umbra + enter button
├── auth.tsx                  # Screen 2: Supabase Auth login/register
└── (main)/                   # Authenticated area (requires session)
    ├── _layout.tsx
    ├── new.tsx               # Create new conversation
    └── chat/
        ├── index.tsx         # Screen 3: conversation history list
        └── [id].tsx          # Screen 4: specific conversation with AI

components/ui/                # Button.tsx, Input.tsx
components/chat/              # MessageBubble.tsx, MessageInput.tsx

lib/
├── supabase.ts               # Supabase client
├── gemini.ts                 # Gemini client + SYSTEM_PROMPT constant
└── constants.ts              # Colors, strings, global config

hooks/
├── useAuth.ts                # Session management
└── useConversation.ts        # Message/conversation logic

types/index.ts                # Global types (Message, Conversation)
```

## Navigation Flow

```
App opens
  ├── No session → onboarding → auth → (main)
  └── Has session → (main) → chat/index (history) → new.tsx or chat/[id].tsx
```

## DB Schema

Two tables in Supabase with RLS policies — see `INIT.md` for full SQL. Key point: `user_id` on `conversations` and `conversation_id` on `messages` are the ownership boundaries enforced by RLS.

## Build Order

Build screens in this order — do not skip ahead:
1. `app/onboarding.tsx`
2. `app/auth.tsx`
3. `app/(main)/chat/index.tsx`
4. `app/(main)/chat/[id].tsx`