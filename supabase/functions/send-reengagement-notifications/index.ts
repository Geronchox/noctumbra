import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

const MESSAGES = [
  '¿Qué estás pensando? 🌙',
  'Noctumbra te espera. ¿Qué hay en tu cabeza? 🌙',
  'A veces escribirlo ayuda. ¿Qué está pasando? 🌙',
  '¿Cómo terminó el día? 🌙',
  'Hay algo que procesar. Noctumbra escucha. 🌙',
];

Deno.serve(async (req: Request) => {
  const cronSecret = Deno.env.get('CRON_SECRET');
  const providedSecret = req.headers.get('x-cron-secret');

  if (!cronSecret || providedSecret !== cronSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseServiceKey) {
    return new Response(JSON.stringify({ error: 'Missing environment variables' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Fetch users who haven't been seen in the last 1 minute (for testing)
  // Change to 24 hours in production: new Date(Date.now() - 24 * 60 * 60 * 1000)
  const threshold = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, push_token')
    .not('push_token', 'is', null)
    .lt('last_seen_at', threshold);

  if (error) {
    console.error('Error fetching profiles:', error);
    return new Response(JSON.stringify({ error: 'DB error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!profiles || profiles.length === 0) {
    console.log('No users to notify');
    return new Response(JSON.stringify({ notified: 0 }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const messages = profiles.map((profile) => ({
    to: profile.push_token,
    sound: 'default',
    title: 'Noctumbra',
    body: MESSAGES[Math.floor(Math.random() * MESSAGES.length)],
    data: { screen: 'chat' },
  }));

  const expoRes = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Accept-Encoding': 'gzip, deflate',
    },
    body: JSON.stringify(messages),
  });

  const expoData = await expoRes.json();
  console.log('Expo push response:', JSON.stringify(expoData));

  return new Response(JSON.stringify({ notified: profiles.length, expoData }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
