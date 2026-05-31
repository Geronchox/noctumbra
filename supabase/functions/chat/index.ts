import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

const messages = [
  '¿Qué estás pensando? 🌙',
  'Tu espacio te espera. ¿Qué tenés en mente hoy?',
  'Abrí Noctumbra y contá lo que sentís',
  '¿Hace cuánto no te desahogás? Estamos acá.',
  'Un pensamiento al día aleja al caos. ¿Cuál es el tuyo?',
];

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  // Buscar usuarios que no abrieron la app en las últimas 24 horas
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { data: usuarios, error } = await supabase
    .from('profiles')
    .select('push_token')
    .not('push_token', 'is', null)
    .lt('last_seen_at', oneDayAgo);

  if (error) {
    console.error('Error consultando profiles:', error);
    return new Response('Error', { status: 500 });
  }

  if (!usuarios || usuarios.length === 0) {
    return new Response('No hay usuarios inactivos', { status: 200 });
  }

  // Elegir un mensaje random
  const mensaje = messages[Math.floor(Math.random() * messages.length)];

  // Armar el payload para Expo
  const notifications = usuarios.map((u) => ({
    to: u.push_token,
    title: 'Noctumbra',
    body: mensaje,
    sound: 'default',
  }));

  // Mandar las notificaciones
  const response = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(notifications),
  });

  const result = await response.json();
  console.log('Resultado Expo:', JSON.stringify(result));

  return new Response(JSON.stringify({ enviadas: notifications.length }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});