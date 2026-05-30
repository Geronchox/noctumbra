import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';

// Configura cómo se muestran las notificaciones cuando la app está abierta
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function registerForPushNotifications(): Promise<string | null> {
  // Las push notifications solo funcionan en dispositivos físicos
  if (!Device.isDevice) {
    console.log('Las push notifications requieren un dispositivo físico');
    return null;
  }

  // Pedir permiso
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Permiso de notificaciones denegado');
    return null;
  }

  // Obtener el Expo Push Token
  const tokenData = await Notifications.getExpoPushTokenAsync({
    projectId: '18f69c56-fe2e-44bb-849f-26bdbc2e8e6b', // lo reemplazamos en un segundo
  });

  return tokenData.data;
}

async function saveTokenToSupabase(token: string) {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return;

  // Upsert: si ya existe el perfil lo actualiza, si no lo crea
  const { error } = await supabase
    .from('profiles')
    .upsert({
      id: user.id,
      push_token: token,
      last_seen_at: new Date().toISOString(),
    });

  if (error) {
    console.error('Error guardando push token:', error);
  }
}

async function updateLastSeen() {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return;

  await supabase
    .from('profiles')
    .upsert({
      id: user.id,
      last_seen_at: new Date().toISOString(),
    });
}

export function useNotifications() {
  useEffect(() => {
    // Registrar notificaciones y guardar token
    registerForPushNotifications().then((token) => {
      if (token) {
        saveTokenToSupabase(token);
      }
    });

    // Actualizar last_seen_at cuando el usuario abre la app
    updateLastSeen();

    // Canal de notificaciones para Android (obligatorio en Android 8+)
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      });
    }
  }, []);
}