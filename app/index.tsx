import React from 'react';
import { Redirect } from 'expo-router';
import { useAuthContext } from '../contexts/AuthContext';

export default function Index() {
  const { session, loading } = useAuthContext();

  if (loading) {
    return null;
  }

  if (session) {
    return <Redirect href="/(main)/(tabs)/home" />;
  }

  return <Redirect href="/onboarding" />;
}





