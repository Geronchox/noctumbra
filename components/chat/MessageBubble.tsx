import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { Message } from '../../types';

type Props = {
  item: Message;
  index: number;
};

export function MessageBubble({ item, index }: Props) {
  const { theme } = useTheme();
  const isUser = item.role === 'user';

  return (
    <View
      style={[
        styles.container,
        isUser ? styles.userContainer : styles.assistantContainer,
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
        <Text style={[styles.text, { color: theme.textPrimary }]}>{item.content}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  userContainer: {
    justifyContent: 'flex-end',
  },
  assistantContainer: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
  },
});
