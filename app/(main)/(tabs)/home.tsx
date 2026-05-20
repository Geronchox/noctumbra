import React, { useCallback, useState } from 'react';
import {
  Alert,
  View,
  Text,
  ScrollView,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import { useTheme } from '../../../contexts/ThemeContext';
import type { Conversation } from '../../../types';

function getRelativeTime(dateString: string): string {
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMinutes < 1) return 'ahora';
  if (diffMinutes < 60) return `hace ${diffMinutes} min`;
  if (diffHours < 24) return `hace ${diffHours} hora${diffHours > 1 ? 's' : ''}`;
  if (diffDays === 1) return 'ayer';
  if (diffDays < 7) return `hace ${diffDays} día${diffDays > 1 ? 's' : ''}`;
  return date.toLocaleDateString('es-AR');
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [allConversations, setAllConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      fetchConversations();
    }, [])
  );

  async function fetchConversations() {
    setLoading(true);
    try {
      const { data: recentData, error: recentError } = await supabase
        .from('conversations')
        .select('id, title, created_at')
        .order('created_at', { ascending: false })
        .limit(3);

      const { data: allData, error: allError } = await supabase
        .from('conversations')
        .select('id, title, created_at')
        .order('created_at', { ascending: false });

      if (recentError || allError) {
        setConversations([]);
        setAllConversations([]);
      } else {
        setConversations(recentData as Conversation[]);
        setAllConversations(allData as Conversation[]);
      }
    } catch (err) {
      setConversations([]);
      setAllConversations([]);
    } finally {
      setLoading(false);
    }
  }

  function handleConversationPress(conversationId: string) {
    router.push(`/(main)/chat/${conversationId}`);
  }

  async function handleDeleteConversation(conversationId: string) {
    Alert.alert(
      'Eliminar conversación',
      '¿Estás seguro? Esta acción no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('conversations')
              .delete()
              .eq('id', conversationId);

            if (error) {
              console.error('Error deleting conversation:', error.message);
              return;
            }

            setConversations((prev) => prev.filter((c) => c.id !== conversationId));
            setAllConversations((prev) => prev.filter((c) => c.id !== conversationId));
          },
        },
      ]
    );
  }

  function renderItem({ item }: { item: Conversation }) {
    return (
      <Pressable
        onPress={() => handleConversationPress(item.id)}
        onLongPress={() => handleDeleteConversation(item.id)}
        style={[styles.row, { backgroundColor: theme.surface }]}>
        <Text style={[styles.title, { color: theme.textPrimary }]}>{item.title}</Text>
        <Text style={[styles.date, { color: theme.textSecondary }]}>
          {getRelativeTime(item.created_at)}
        </Text>
      </Pressable>
    );
  }

  function renderSeparator() {
    return <View style={[styles.separator, { backgroundColor: theme.border }]} />;
  }

  function renderEmptyState() {
    return (
      <View style={styles.emptyContainer}>
        <Image
          source={require('@/assets/images/icon.png')}
          style={styles.emptyIcon}
        />
        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
          ¿Qué es algo que sabés pero que todavía no te animaste a pensar del todo?
        </Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + 16, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right },
        ]}>
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>noctumbra</Text>
        <TouchableOpacity onPress={() => router.push('/(main)/settings')} hitSlop={12}>
          <Text style={[styles.settingsIcon, { color: theme.textSecondary }]}>⚙</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.listContent}>
        {allConversations.length > 0 && (
          <View style={styles.sectionLabelContainer}>
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>RECIENTES</Text>
          </View>
        )}
        {conversations.map((item, index) => (
          <React.Fragment key={item.id}>
            {renderItem({ item })}
            {index < conversations.length - 1 && renderSeparator()}
          </React.Fragment>
        ))}

        {allConversations.length > 3 && (
          <>
            <View style={[styles.sectionDivider, { backgroundColor: theme.border }]} />
            <View style={styles.sectionLabelContainer}>
              <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>TODAS</Text>
            </View>
            {allConversations.slice(3).map((item, index) => (
              <React.Fragment key={item.id}>
                {renderItem({ item })}
                {index < allConversations.length - 6 && renderSeparator()}
              </React.Fragment>
            ))}
          </>
        )}

        {allConversations.length === 0 && renderEmptyState()}
      </ScrollView>

      <TouchableOpacity
        style={[styles.fab, { backgroundColor: theme.accent, bottom: insets.bottom + 24, right: insets.right + 24 }]}
        onPress={async () => {
          const { data: sessionData } = await supabase.auth.getSession();
          const currentUser = sessionData.session?.user;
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
        }}>
        <Text style={styles.fabIcon}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: '300',
    letterSpacing: 2,
  },
  settingsIcon: {
    fontSize: 22,
  },
  sectionLabelContainer: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  listContent: {
    paddingHorizontal: 16,
    flexGrow: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 4,
  },
  date: {
    fontSize: 13,
  },
  separator: {
    height: 1,
    marginHorizontal: 16,
  },
  sectionDivider: {
    height: 1,
    marginVertical: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingVertical: 64,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 18,
    marginBottom: 24,
  },
  emptyText: {
    fontSize: 18,
    textAlign: 'center',
    lineHeight: 28,
    fontWeight: '300',
  },
  fab: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  fabIcon: {
    fontSize: 32,
    color: '#FFFFFF',
    fontWeight: '300',
    lineHeight: 32,
  },
});
