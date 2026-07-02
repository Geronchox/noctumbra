import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

type Props = {
  title: string;
  onBack: () => void;
  onLongPressTitle: () => void;
  paddingTop: number;
};

export function ChatHeader({ title, onBack, onLongPressTitle, paddingTop }: Props) {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.surface,
          borderBottomColor: theme.border,
          paddingTop,
        },
      ]}>
      <Pressable onPress={onBack} hitSlop={12} style={styles.sideSlot}>
        <Text style={[styles.backText, { color: theme.textPrimary }]}>←</Text>
      </Pressable>
      <Pressable onLongPress={onLongPressTitle} delayLongPress={400} style={styles.titleSlot}>
        <Text
          style={[styles.title, { color: theme.textPrimary }]}
          numberOfLines={1}
          ellipsizeMode="tail">
          {title}
        </Text>
      </Pressable>
      <View style={styles.sideSlot} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  sideSlot: {
    width: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  backText: {
    fontSize: 22,
  },
  titleSlot: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '500',
    textAlign: 'center',
  },
});
