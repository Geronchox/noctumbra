import React from 'react';
import { Pressable, Text, StyleSheet, PressableProps } from 'react-native';
import { COLORS } from '../../lib/constants';

type ButtonProps = PressableProps & {
  title: string;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
};

export default function Button({ title, variant = 'primary', disabled = false, style, ...pressableProps }: ButtonProps) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' ? styles.primary : styles.secondary,
        disabled && styles.disabled,
        { opacity: pressed ? 0.8 : 1 },
        style,
      ]}
      disabled={disabled}
      {...pressableProps}>
      <Text style={[
        styles.buttonText,
        variant === 'primary' ? styles.primaryText : styles.secondaryText,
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
  primary: {
    backgroundColor: COLORS.accent,
  },
  secondary: {
    backgroundColor: COLORS.accentDim,
  },
  disabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '500',
  },
  primaryText: {
    color: COLORS.background,
  },
  secondaryText: {
    color: COLORS.textPrimary,
  },
});
