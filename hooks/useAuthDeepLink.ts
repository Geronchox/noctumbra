import { useEffect } from 'react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';

export function useAuthDeepLink() {
  useEffect(() => {
    const handleDeepLink = async (url: string) => {
      const fragment = url.split('#')[1];

      if (!fragment) {
        return;
      }

      const params = Object.fromEntries(new URLSearchParams(fragment));
      const accessToken = params.access_token;
      const refreshToken = params.refresh_token;

      if (!accessToken || !refreshToken) {
        return;
      }

      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });

      if (error) {
        console.error('Error setting session:', error.message);
        router.replace('/auth');
        return;
      }

      router.replace('/(main)/(tabs)/home');
    };

    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink(url);
    });

    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleDeepLink(url);
    });

    return () => subscription.remove();
  }, []);
}
