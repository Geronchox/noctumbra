import React, { useRef, useEffect } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useAuth } from '../../../hooks/useAuth';
import { useTheme } from '../../../contexts/ThemeContext';
import { useConversations } from '../../../hooks/useConversations';

export default function TabsLayout() {
  const { theme } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { createConversation } = useConversations();

  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  async function handleCreateConversation() {
    const currentUser = userRef.current;
    if (!currentUser) return;

    const id = await createConversation(currentUser.id);
    if (id) {
      router.push(`/(main)/chat/${id}`);
    }
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { display: 'none', backgroundColor: theme.background },
        tabBarShowLabel: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.textSecondary,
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
            handleCreateConversation();
          },
        })}
        options={{
          tabBarButton: () => (
            <TouchableOpacity
              onPress={handleCreateConversation}
              style={styles.centerButton}
              activeOpacity={0.7}>
              <Text style={[styles.centerButtonIcon, { color: theme.accent }]}>+</Text>
            </TouchableOpacity>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  centerButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerButtonIcon: {
    fontSize: 30,
    fontWeight: '300',
    lineHeight: 32,
  },
});
