import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  FlatList,
  Text,
  ActivityIndicator,
  StyleSheet,
  Keyboard,
  Platform,
  KeyboardAvoidingView,
  BackHandler,
  AppState,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import { useConversation } from '../../../hooks/useConversation';
import { useTheme } from '../../../contexts/ThemeContext';
import { warmUpEdgeFunction, summarizeConversation } from '@/lib/gemini';
import { Message } from '../../../types';
import { ChatHeader } from '../../../components/chat/ChatHeader';
import { MessageBubble } from '../../../components/chat/MessageBubble';
import { RenameModal } from '../../../components/chat/RenameModal';
import { MessageInput } from '../../../components/chat/MessageInput';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { messages, loading, sending, error, sendMessage, title } = useConversation(id as string);

  const [inputText, setInputText] = useState<string>('');
  const [conversationTitle, setConversationTitle] = useState<string>('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameText, setRenameText] = useState('');

  const flatListRef = useRef<FlatList<Message>>(null);
  const appStateRef = useRef(AppState.currentState);
  const summarizeCalled = useRef(false);

  useEffect(() => {
    warmUpEdgeFunction();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (
        appStateRef.current === 'active' &&
        (nextState === 'background' || nextState === 'inactive')
      ) {
        const history = messages.map((m) => ({ role: m.role, parts: [{ text: m.content }] }));
        if (!summarizeCalled.current) {
          summarizeCalled.current = true;
          summarizeConversation(history);
        }
      }
      appStateRef.current = nextState;
    });
    return () => subscription.remove();
  }, [messages]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardVisible(true);
      setKeyboardHeight(e.endCoordinates.height + 58);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardVisible(false);
      setKeyboardHeight(0);
    });
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'android') return;
    const show = Keyboard.addListener('keyboardWillShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    async function fetchTitle() {
      const { data } = await supabase
        .from('conversations')
        .select('title')
        .eq('id', id)
        .single();
      if (data) setConversationTitle(data.title);
    }
    fetchTitle();
  }, [id]);

  useEffect(() => {
    if (flatListRef.current && messages.length > 0) {
      flatListRef.current.scrollToEnd({ animated: true });
    }
  }, [messages]);

  function handleBack() {
    const history = messages.map((m) => ({ role: m.role, parts: [{ text: m.content }] }));
    if (!summarizeCalled.current) {
      summarizeCalled.current = true;
      summarizeConversation(history);
    }
    router.back();
  }

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
  }, [messages]);

  function handleRenamePress() {
    setRenameText(title || conversationTitle);
    setShowRenameModal(true);
  }

  async function handleRenameConfirm() {
    if (!renameText.trim()) return;
    const { error: renameError } = await supabase
      .from('conversations')
      .update({ title: renameText.trim() })
      .eq('id', id);
    if (!renameError) setConversationTitle(renameText.trim());
    setShowRenameModal(false);
  }

  async function handleSend() {
    if (!inputText.trim()) return;
    sendMessage(inputText);
    setInputText('');
  }

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={insets.top - 28}>
        <View
          style={[
            styles.flex,
            { backgroundColor: theme.background },
            Platform.OS === 'android' && { paddingBottom: keyboardHeight },
          ]}>
          <ChatHeader
            title={title || conversationTitle}
            onBack={handleBack}
            onLongPressTitle={handleRenamePress}
            paddingTop={insets.top + 12}
          />

          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={({ item, index }) => <MessageBubble item={item} index={index} />}
            keyExtractor={(item: Message) => item.id}
            contentContainerStyle={styles.listContent}
            style={styles.list}
          />

          {error && (
            <View style={styles.errorContainer}>
              <Text style={[styles.errorText, { color: theme.textSecondary }]}>
                {error === 'RATE_LIMIT_EXCEEDED'
                  ? 'Límite diario alcanzado. Volvé mañana.'
                  : error}
              </Text>
            </View>
          )}

          <MessageInput
            value={inputText}
            onChangeText={setInputText}
            onSend={handleSend}
            sending={sending}
            keyboardVisible={keyboardVisible}
            paddingBottom={insets.bottom + 8}
            paddingLeft={12 + insets.left}
            paddingRight={12 + insets.right}
          />
        </View>
      </KeyboardAvoidingView>

      <RenameModal
        visible={showRenameModal}
        value={renameText}
        onChange={setRenameText}
        onConfirm={handleRenameConfirm}
        onCancel={() => setShowRenameModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  errorContainer: {
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  errorText: {
    fontSize: 13,
    textAlign: 'center',
    fontStyle: 'italic',
  },
});
