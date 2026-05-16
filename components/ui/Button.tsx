import React from 'react';
import { Pressable, Text, StyleSheet, PressableProps } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

type ButtonProps = PressableProps & {
  title: string;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
};

export default function Button({ title, variant = 'primary', disabled = false, style, ...pressableProps }: ButtonProps) {
  const { theme } = useTheme();

  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        variant === 'primary'
          ? { backgroundColor: theme.accent }
          : { backgroundColor: theme.accentDim },
        disabled && styles.disabled,
        { opacity: pressed ? 0.8 : 1 },
        style,
      ]}
      disabled={disabled}
      {...pressableProps}>
      <Text
        style={[
          styles.buttonText,
          { color: variant === 'primary' ? theme.background : theme.textPrimary },
        ]}>
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: '100%',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '500',
  },
});
