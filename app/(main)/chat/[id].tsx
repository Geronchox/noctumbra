import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Keyboard,
  Platform,
  Pressable,
  Modal,
  KeyboardAvoidingView,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../../lib/supabase';
import { useConversation } from '../../../hooks/useConversation';
import { useTheme } from '../../../contexts/ThemeContext';
import { useAuth } from '../../../hooks/useAuth';
import { checkAndIncrementUsage } from '../../../lib/gemini';
import { MAX_INPUT_LENGTH } from '@/lib/constants';
import { Message } from '../../../types';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { messages, loading, sending, error, sendMessage, title } = useConversation(id as string);
  const [inputText, setInputText] = useState<string>('');
  const [conversationTitle, setConversationTitle] = useState<string>('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameText, setRenameText] = useState('');
  const flatListRef = useRef<FlatList<Message>>(null);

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
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'android') return;
    const show = Keyboard.addListener('keyboardWillShow', () => {
      setKeyboardVisible(true);
    });
    const hide = Keyboard.addListener('keyboardWillHide', () => {
      setKeyboardVisible(false);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    async function fetchTitle() {
      const { data } = await supabase
        .from('conversations')
        .select('title')
        .eq('id', id)
        .single();
      if (data) {
        setConversationTitle(data.title);
      }
    }
    fetchTitle();
  }, [id]);

  useEffect(() => {
    if (flatListRef.current && messages.length > 0) {
      flatListRef.current.scrollToEnd({ animated: true });
    }
  }, [messages]);

  const handleSend = async () => {
  if (!inputText.trim()) return;

  //console.log('USER EN HANDLE SEND:', user);  // 

  if (user) {
    const result = await checkAndIncrementUsage(user.id, supabase);
    //console.log('RESULT:', result);  //
    if (!result.allowed) {
      setShowLimitModal(true);
      return;
    }
  }

  sendMessage(inputText);
  setInputText('');
};

  function handleRenamePress() {
    setRenameText(title || conversationTitle);
    setShowRenameModal(true);
  }

  async function handleRenameConfirm() {
    if (!renameText.trim()) return;
    const { error } = await supabase
      .from('conversations')
      .update({ title: renameText.trim() })
      .eq('id', id);
    if (!error) {
      setConversationTitle(renameText.trim());
    }
    setShowRenameModal(false);
  }

  const renderItem = ({ item, index }: { item: Message; index: number }) => {
    const isUser = item.role === 'user';

    return (
      <View
        style={[
          styles.bubbleContainer,
          isUser ? styles.userBubbleContainer : styles.assistantBubbleContainer,
          index === 0 && { marginTop: 8 },
        ]}>
        <View
          style={[
            styles.bubble,
            {
              backgroundColor: isUser ? theme.accentDim : theme.surface,
              borderBottomRightRadius: isUser ? 4 : 16,
              borderBottomLeftRadius: isUser ? 16 : 4,
            },
          ]}>
          <Text style={[styles.bubbleText, { color: theme.textPrimary }]}>{item.content}</Text>
        </View>
      </View>
    );
  };

  const keyExtractor = (item: Message) => item.id;

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  return (
    <View style={[{ flex: 1, backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={insets.top - 28}>
        <View
          style={[
            styles.container,
            { backgroundColor: theme.background },
            Platform.OS === 'android' && { paddingBottom: keyboardHeight },
          ]}>
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border, paddingTop: insets.top + 12 }]}>
          <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
            <Text style={[styles.backText, { color: theme.textPrimary }]}>←</Text>
          </Pressable>
          <Pressable onLongPress={handleRenamePress} delayLongPress={400} style={{ flex: 1 }}>
            <Text
              style={[styles.headerTitle, { color: theme.textPrimary }]}
              numberOfLines={1}
              ellipsizeMode="tail">
              {title || conversationTitle}
            </Text>
          </Pressable>
          <View style={styles.backButton} />
        </View>

        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          style={styles.list}
        />

        {error && (
          <View style={styles.errorContainer}>
            <Text style={[styles.errorText, { color: theme.textSecondary }]}>{error}</Text>
          </View>
        )}

        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: theme.background,
              borderTopColor: theme.border,
              paddingBottom: keyboardVisible ? 8 : insets.bottom + 8,
              paddingLeft: 12 + insets.left,
              paddingRight: 12 + insets.right,
            },
          ]}>
          <TextInput
            style={[styles.input, { backgroundColor: theme.surface, color: theme.textPrimary }]}
            value={inputText}
            onChangeText={setInputText}
            placeholder="Escribí algo..."
            placeholderTextColor={theme.textSecondary}
            maxLength={MAX_INPUT_LENGTH}
            multiline
            editable={!sending}
          />
          <TouchableOpacity
            style={[styles.sendButton, { backgroundColor: theme.accent }, sending && styles.sendButtonDisabled]}
            onPress={handleSend}
            disabled={sending || !inputText.trim()}>
            {sending ? (
              <ActivityIndicator size="small" color={theme.textPrimary} />
            ) : (
              <Text style={[styles.sendButtonText, { color: theme.textPrimary }]}>→</Text>
            )}
          </TouchableOpacity>
        </View>
        </View>
      </KeyboardAvoidingView>

      <Modal
        visible={showLimitModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowLimitModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Límite diario alcanzado
            </Text>
            <Text style={[styles.modalBody, { color: theme.textSecondary }]}>
              Llegaste a los 40 mensajes de hoy. Tu límite se reinicia a las 00:00 UTC. Volvé mañana para seguir chateando con noctumbra.
            </Text>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: theme.accent }]}
              onPress={() => setShowLimitModal(false)}>
              <Text style={[styles.modalButtonText, { color: theme.textPrimary }]}>
                Entendido
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showRenameModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowRenameModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Renombrar conversación
            </Text>
            <TextInput
              value={renameText}
              onChangeText={setRenameText}
              style={[
                styles.renameInput,
                { backgroundColor: theme.background, color: theme.textPrimary },
              ]}
              autoFocus={true}
              selectTextOnFocus={true}
            />
            <View style={styles.renameButtonRow}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: theme.border }]}
                onPress={() => setShowRenameModal(false)}>
                <Text style={[styles.modalButtonText, { color: theme.textPrimary }]}>
                  Cancelar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: theme.accent }]}
                onPress={handleRenameConfirm}>
                <Text style={[styles.modalButtonText, { color: theme.textPrimary }]}>
                  Guardar
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  backText: {
    fontSize: 22,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '500',
    flex: 1,
    textAlign: 'center',
  },
  loadingContainer: {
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
  bubbleContainer: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  userBubbleContainer: {
    justifyContent: 'flex-end',
  },
  assistantBubbleContainer: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  bubbleText: {
    fontSize: 16,
    lineHeight: 22,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderTopWidth: 1,
    paddingVertical: 8,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginRight: 8,
    maxHeight: 100,
    fontSize: 16,
  },
  sendButton: {
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 50,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendButtonText: {
    fontSize: 22,
    fontWeight: '600',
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
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  modalCard: {
    width: '80%',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalBody: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  modalButton: {
    borderRadius: 12,
    paddingHorizontal: 32,
    paddingVertical: 12,
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  renameInput: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    width: '100%',
    marginBottom: 16,
  },
  renameButtonRow: {
    flexDirection: 'row',
    gap: 8,
  },
});
