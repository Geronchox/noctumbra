import React, { useRef, useEffect } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { Text, StyleSheet, TouchableOpacity } from 'react-native';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../hooks/useAuth';
import { useTheme } from '../../../contexts/ThemeContext';
import { DARK_THEME } from '../../../lib/theme';

export default function TabsLayout() {
  const { theme } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const userRef = useRef(user);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  async function createConversation() {
    const currentUser = userRef.current;
    if (!currentUser) return;

    const { data, error } = await supabase
      .from('conversations')
      .insert({
        user_id: currentUser.id,
        title: 'Nueva conversación',
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating conversation:', error);
      return;
    }

    router.push(`/(main)/chat/${data.id}`);
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { display: 'none', backgroundColor: theme.background },
        tabBarShowLabel: false,
        tabBarActiveTintColor: DARK_THEME.accent,
        tabBarInactiveTintColor: DARK_THEME.textSecondary,
      }}>
      <Tabs.Screen
        name="home"
        options={{
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 24, color }}>⌂</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="new"
        listeners={() => ({
          tabPress: (e) => {
            e.preventDefault();
            createConversation();
          },
        })}
        options={{
          tabBarButton: (props) => (
            <TouchableOpacity
              onPress={createConversation}
              style={styles.centerButton}
              activeOpacity={0.7}>
              <Text style={styles.centerButtonIcon}>+</Text>
            </TouchableOpacity>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: DARK_THEME.background,
    borderTopColor: DARK_THEME.border,
    borderTopWidth: 1,
    height: 60,
    paddingBottom: 8,
    paddingTop: 8,
  },
  centerButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerButtonIcon: {
    fontSize: 30,
    color: DARK_THEME.accent,
    fontWeight: '300',
    lineHeight: 32,
  },
});
