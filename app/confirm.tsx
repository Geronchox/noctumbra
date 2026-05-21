import { useEffect } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { supabase } from '@/lib/supabase';

export default function AuthConfirmScreen() {
  const router = useRouter();

  useEffect(() => {
    const handleDeepLink = async (url: string) => {
      // Supabase manda los tokens como fragment: noctumbra://auth/confirm#access_token=...
      const parsed = Linking.parse(url);
      const fragment = url.split('#')[1];

      if (!fragment) {
        router.replace('/(auth)/auth');
        return;
      }

      const params = Object.fromEntries(new URLSearchParams(fragment));

      if (params.access_token && params.refresh_token) {
        const { error } = await supabase.auth.setSession({
          access_token: params.access_token,
          refresh_token: params.refresh_token,
        });

        if (error) {
          console.error('Error setting session:', error.message);
          router.replace('/auth');
          return;
        }

        router.replace('/(main)/(tabs)/home');
      } else {
        router.replace('/(auth)/auth');
      }
    };

    // Captura la URL que abrió la app
    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink(url);
    });

    // Captura si la app ya estaba abierta y llegó el link
    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleDeepLink(url);
    });

    return () => subscription.remove();
  }, []);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#534AB7" />
      <Text style={styles.text}>Verificando tu cuenta...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D1117',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  text: {
    color: '#A09DC0',
    fontSize: 16,
  },
});