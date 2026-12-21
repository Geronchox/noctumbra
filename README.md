# Noctumbra

Desarrollé un diario para Android que te ayuda a empezar a escribir. Podés elegir si preferís que la IA te haga preguntas o te dé espacio. Cuando volvés otro día, puede retomar un tema de una charla anterior.

**Android · MVP en pausa** · [Ver las cinco pantallas y el proyecto en mi portfolio](https://gruiz.dev/noctumbra/)

<p>
  <img src="docs/screenshots/preferencias.webp" width="30%" alt="Cuestionario para elegir qué tipo de interacción preferís">
  <img src="docs/screenshots/pregunta.webp" width="30%" alt="Pregunta de apertura para empezar a escribir">
  <img src="docs/screenshots/chat.webp" width="30%" alt="Ejemplo de una conversación sobre expectativas personales">
</p>

*Preferencias, pregunta inicial y conversación. Vistas de presentación basadas en capturas de Android.*

## Decisiones de desarrollo

- **Cómo acompañar a cada persona.** El cuestionario tiene seis preguntas opcionales. Convertí las respuestas en instrucciones para el chat con un mapeo en el servidor. Así puedo ajustar el texto sin publicar otra versión de la app ni consumir una llamada a la IA. [Ver el mapeo](supabase/functions/save-onboarding-profile/index.ts)
- **Qué recordar.** Separé las preferencias del cuestionario de las observaciones que genera la IA. Guardo como máximo un patrón, una tensión y un tema por persona. Cada observación nueva reemplaza a la anterior de su categoría. [Ver el esquema](supabase/migrations/0002_user_memory.sql) · [Ver cómo se arma el contexto](supabase/functions/chat/index.ts)
- **Confirmación por correo en Android.** El enlace podía abrir la app cuando la pantalla que lo escuchaba ya se había cerrado. Moví el manejo del enlace a la raíz de la app y agregué una comprobación de sesión al entrar a las pantallas privadas. [Ver el manejo de enlaces](hooks/useAuthDeepLink.ts) · [Ver la navegación](app/%28main%29/_layout.tsx)

## Arquitectura

```mermaid
flowchart LR
    App["Android · Expo y React Native"] --> Auth["Supabase Auth"]
    App -->|Historial| DB["PostgreSQL con RLS"]
    App -->|Sesión y mensajes| Edge["Edge Functions · Deno"]
    Edge -->|Perfil y memoria| DB
    Edge -->|Chat y resúmenes| IA["Gemini"]
```

Escribí la app en TypeScript con Expo SDK 54 y Expo Router. La sesión se guarda en SecureStore. Las llamadas a Gemini salen del servidor.

| Función | Responsabilidad |
| --- | --- |
| [chat](supabase/functions/chat/index.ts) | Arma el contexto, conversa y genera títulos. Configuré 50 solicitudes diarias por persona y 550 en total. Tanto el título como la respuesta consumen cuota. |
| [summarize](supabase/functions/summarize/index.ts) | Al salir del chat o pasar la app a segundo plano, comprueba quién es el dueño de la charla y recupera sus mensajes. A partir de cuatro mensajes puede extraer recuerdos. |
| [save-onboarding-profile](supabase/functions/save-onboarding-profile/index.ts) | Guarda las preferencias cuando la persona inicia sesión. |
| [send-reengagement-notifications](supabase/functions/send-reengagement-notifications/index.ts) | Una tarea programada solicita recordatorios a Expo Push para quienes llevan más de 24 horas sin actividad. |

## Estado del MVP

La app quedó en pausa antes de publicarse en Google Play. El servicio de IA de mi instalación está sin créditos. Para probar el chat necesitás tus propios servicios. La entrega de notificaciones en un dispositivo físico quedó pendiente de verificación.

En el MVP usé Gemini 2.5 Flash para conversar y Flash Lite para resumir. El chat admite cambiar de modelo con `GEMINI_MODEL`. El modelo de resumen está fijado en el código y su disponibilidad depende de la cuenta de Google. [Disponibilidad de los modelos](https://ai.google.dev/gemini-api/docs/deprecations)

## Ejecutar en Android

Necesitás Node.js compatible con Expo SDK 54, pnpm, la CLI de Supabase, un proyecto nuevo de Supabase, acceso a Gemini y un entorno de [desarrollo Android configurado para Expo](https://docs.expo.dev/get-started/set-up-your-environment/).

1. Instalá las dependencias y prepará el archivo local de configuración.

   ```bash
   pnpm install --frozen-lockfile
   cp .env.example .env
   ```

   Completá `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` con la URL y la clave pública del proyecto. Guardá las credenciales privadas en los secretos de las Edge Functions.

2. En el editor SQL de una **base de Supabase vacía**, ejecutá los cuatro archivos de [migraciones](supabase/migrations/) en orden, de `0001` a `0004`. Crean seis tablas, sus políticas de acceso y el contador global. Si ya tenés un esquema creado a mano, comparalo antes de aplicar los archivos.

3. En Supabase Auth habilitá el registro con correo y su confirmación. Agregá `noctumbra://confirm` a las URL permitidas. Para Google, configurá también el proveedor OAuth y la URL de retorno que genera [AuthSession](app/auth.tsx) en tu build. El archivo local `supabase/config.toml` usa valores de desarrollo.

4. En el panel de Supabase, configurá `GEMINI_API_KEY` y `GEMINI_MODEL` para las funciones. Vinculá tu proyecto y desplegá las funciones de la app.

   ```bash
   supabase login
   supabase link --project-ref TU_PROJECT_REF
   supabase functions deploy chat
   supabase functions deploy summarize
   supabase functions deploy save-onboarding-profile
   ```

5. Para usar tu propio proyecto de Firebase, descargá la configuración Android de tu aplicación como `google-services.json` en la raíz. El paquete declarado en [app.json](app.json) es `com.geronchox.noctumbra`. Compilá la app en un emulador o dispositivo conectado.

   ```bash
   pnpm android
   ```

### Recordatorios opcionales

Para probar las notificaciones usá un dispositivo físico, tu propio proyecto de Expo y credenciales FCM. Actualizá el identificador de proyecto en [app.json](app.json) y [useNotifications.ts](hooks/useNotifications.ts). Configurá `CRON_SECRET` en Supabase, desplegá `send-reengagement-notifications` y programá la llamada diaria con el encabezado `x-cron-secret`. La programación del MVP se hizo desde el panel.

[Más detalles de implementación](INIT.md) · [Gerónimo Ruiz](https://gruiz.dev) · [LinkedIn](https://www.linkedin.com/in/geronimo-ruiz-531613303/)
