import React from 'react';
import { Stack, Redirect } from 'expo-router';
import { useAuth } from '../../hooks/useAuth';

export default function MainLayout() {
  const {loading, session} = useAuth();

  if(loading){
    return null;
  }

  if(!session){
    return <Redirect href="/auth" />; 
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
        animation: 'slide_from_right',
      }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="chat/[id]" />
    </Stack>
  );
}

