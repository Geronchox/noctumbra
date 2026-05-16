import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../hooks/useAuth';

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, themeKey, toggleTheme } = useTheme();
  const { user } = useAuth();

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace('/auth');
  }

  function handleChangePassword() {
    Alert.alert('Próximamente');
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 12,
            paddingLeft: 16 + insets.left,
            paddingRight: 16 + insets.right,
          },
        ]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
          <Text style={[styles.backText, { color: theme.textPrimary }]}>←</Text>
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Configuración</Text>
      </View>

      <View style={styles.sectionLabelContainer}>
        <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>APARIENCIA</Text>
      </View>

      <View style={[styles.row, { backgroundColor: theme.surface }]}>
        <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Tema</Text>
        <View style={styles.toggleContainer}>
          <Pressable
            onPress={() => { if (themeKey !== 'dark') toggleTheme(); }}
            style={[
              styles.toggleOption,
              themeKey === 'dark' && { backgroundColor: theme.accentDim },
            ]}>
            <Text
              style={[
                styles.toggleText,
                { color: themeKey === 'dark' ? theme.textPrimary : theme.textSecondary },
              ]}>
              Oscuro
            </Text>
          </Pressable>
          <Pressable
            onPress={() => { if (themeKey !== 'light') toggleTheme(); }}
            style={[
              styles.toggleOption,
              themeKey === 'light' && { backgroundColor: theme.accentDim },
            ]}>
            <Text
              style={[
                styles.toggleText,
                { color: themeKey === 'light' ? theme.textPrimary : theme.textSecondary },
              ]}>
              Claro
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.sectionLabelContainer, styles.sectionLabelSpacing]}>
        <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>CUENTA</Text>
      </View>

      <View style={[styles.row, { backgroundColor: theme.surface }]}>
        <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Email</Text>
        <Text
          style={[styles.rowValue, { color: theme.textSecondary }]}
          numberOfLines={1}
          ellipsizeMode="middle">
          {user?.email ?? ''}
        </Text>
      </View>

      <View style={[styles.row, styles.rowBordered, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Pressable onPress={handleChangePassword} style={styles.rowPressable}>
          <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Cambiar contraseña</Text>
        </Pressable>
      </View>

      <View style={[styles.row, { backgroundColor: theme.surface }]}>
        <Pressable onPress={handleSignOut} style={styles.rowPressable}>
          <Text style={[styles.rowLabel, { color: '#FF6B6B' }]}>Cerrar sesión</Text>
        </Pressable>
      </View>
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
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  backText: {
    fontSize: 22,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  sectionLabelContainer: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 8,
  },
  sectionLabelSpacing: {
    paddingTop: 16,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowBordered: {
    borderTopWidth: 1,
  },
  rowPressable: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowLabel: {
    fontSize: 16,
  },
  rowValue: {
    fontSize: 14,
    maxWidth: '50%',
  },
  toggleContainer: {
    flexDirection: 'row',
    borderRadius: 8,
    overflow: 'hidden',
  },
  toggleOption: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 6,
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
