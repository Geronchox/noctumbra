# Noctumbra

Un diario para Android con IA, pensado para esos días en que cuesta empezar a escribir. La IA no da consejos: hace preguntas, y si volvés otro día puede retomar algo que ya le contaste.

> **Estado:** en pausa. No está publicada en Google Play y el servidor de IA está sin créditos, así que la app no responde hoy. El código queda como referencia.
> Más contexto y decisiones de diseño: [gruiz.dev/noctumbra](https://gruiz.dev/noctumbra/)

<!-- Agregá acá 2 o 3 capturas: ![Inicio](docs/screenshots/inicio.webp) -->

## Qué hace

- **Quiz de onboarding:** cada persona elige cómo quiere conversar (por ejemplo, pocas preguntas). Las respuestas se convierten en instrucciones para el chat **sin gastar una llamada a la IA**.
- **Chat con memoria entre sesiones:** al terminar una charla, Gemini la resume y guarda patrones, tensiones y temas. En la siguiente conversación se reserva un lugar fijo para las preferencias del quiz y se suman recuerdos, así una charla reciente no desplaza lo que la persona eligió.
- **Login** con email (con confirmación por enlace) y Google.
- **Notificaciones push** para volver a la app, disparadas por una función programada.
- **Tema** claro y oscuro.
- **Límites de uso:** 50 mensajes por día por persona y un tope global diario, para controlar el gasto.

## Stack

| Capa | Tecnología |
|------|-----------|
| App | Expo SDK 54, React Native, TypeScript |
| Navegación | Expo Router (rutas por archivos) |
| Backend, auth y base | Supabase (Auth, PostgreSQL con RLS, Edge Functions en Deno) |
| IA | Gemini 2.5 Flash para conversar, Flash Lite para resumir |
| Sesión en el dispositivo | expo-secure-store |
| Gestor de paquetes | pnpm |

## Cómo se conecta todo

```
App móvil  →  Supabase Edge Functions  →  Gemini
                     ↓
              PostgreSQL (RLS)
```

La app **nunca** habla con Gemini ni tiene su key. Todas las llamadas a la IA salen de las Edge Functions, que validan el token del usuario antes de hacer nada.

| Función | Para qué |
|---------|----------|
| `chat` | Conversa con Gemini, arma el contexto con memoria y aplica los límites de uso |
| `summarize` | Resume una charla y actualiza la memoria (verifica que la charla sea de quien la pide) |
| `save-onboarding-profile` | Guarda las respuestas del quiz como perfil |
| `send-reengagement-notifications` | Manda pushes; la dispara un cron protegido con `CRON_SECRET` |

## Estructura

```
app/          Pantallas (Expo Router): onboarding, quiz, auth, home, chat, settings
components/   UI y piezas del chat
contexts/     Sesión (AuthContext) y tema (ThemeContext)
hooks/        Auth, deep link de confirmación, conversaciones, notificaciones
lib/          Cliente de Supabase y transporte HTTP hacia las funciones
supabase/     Edge Functions, migraciones SQL y config
```

## Correrlo en local

Necesitás Node, pnpm, un proyecto de Supabase y una key de Gemini.

1. Instalá dependencias:
   ```bash
   pnpm install
   ```
2. Creá un `.env` en la raíz (ver `.env.example`):
   ```bash
   EXPO_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=tu_publishable_o_anon_key
   ```
3. Creá las tablas aplicando `supabase/migrations/` desde el SQL Editor del dashboard (son documentación, no se aplican solas).
4. Cargá los secrets de las funciones y desplegalas:
   ```bash
   supabase secrets set GEMINI_API_KEY=... GEMINI_MODEL=gemini-2.5-flash CRON_SECRET=...
   supabase functions deploy
   ```
5. Levantá la app. Usa `expo-dev-client` y notificaciones, así que lo más cómodo es un development build:
   ```bash
   pnpm android
   ```

> La `anon`/publishable key de Supabase es pública por diseño. La seguridad la dan las políticas RLS de cada tabla.

## Qué aprendí / decisiones

- **Separar lo declarado de lo inferido:** las preferencias del quiz y los recuerdos que infiere la IA viven en tipos distintos de memoria, para que uno no pise al otro.
- **Costos acotados desde el servidor:** límites por usuario y globales, con un contador atómico en la base para evitar condiciones de carrera.
- **Confirmación de correo en Android:** el enlace se procesaba en una pantalla que podía dejar de estar activa; moví esa lógica a la raíz de la app y verifico la sesión antes de mostrar conversaciones.

## Autor

Gerónimo Ruiz · [gruiz.dev](https://gruiz.dev) · [LinkedIn](https://www.linkedin.com/in/geronimo-ruiz-531613303/)
