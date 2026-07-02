import React from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { MAX_INPUT_LENGTH } from '../../lib/constants';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  sending: boolean;
  keyboardVisible: boolean;
  paddingBottom: number;
  paddingLeft: number;
  paddingRight: number;
};

export function MessageInput({
  value,
  onChangeText,
  onSend,
  sending,
  keyboardVisible,
  paddingBottom,
  paddingLeft,
  paddingRight,
}: Props) {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.background,
          borderTopColor: theme.border,
          paddingBottom: keyboardVisible ? 8 : paddingBottom,
          paddingLeft,
          paddingRight,
        },
      ]}>
      <TextInput
        style={[styles.input, { backgroundColor: theme.surface, color: theme.textPrimary }]}
        value={value}
        onChangeText={onChangeText}
        placeholder="Escribí algo..."
        placeholderTextColor={theme.textSecondary}
        maxLength={MAX_INPUT_LENGTH}
        multiline
        editable={!sending}
      />
      <TouchableOpacity
        style={[
          styles.sendButton,
          { backgroundColor: theme.accent },
          sending && styles.sendButtonDisabled,
        ]}
        onPress={onSend}
        disabled={sending || !value.trim()}>
        {sending ? (
          <ActivityIndicator size="small" color={theme.textPrimary} />
        ) : (
          <Text style={[styles.sendButtonText, { color: theme.textPrimary }]}>→</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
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
});
