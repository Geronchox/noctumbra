import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../lib/constants';

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Umbra</Text>
        <Text style={styles.description}>
          Un espejo para mirarte desde afuera.
        </Text>
        <Text style={styles.description}>
          Sin juicios. Sin respuestas fáciles. Solo claridad.
        </Text>
      </View>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 32 }]}>
        <Pressable
          style={({ pressed }) => [styles.button, { opacity: pressed ? 0.8 : 1 }]}
          onPress={() => router.push('/auth')}>
          <Text style={styles.buttonText}>Entrar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    paddingTop: 64,
  },
  content: {
    alignItems: 'center',
  },
  title: {
    fontSize: 48,
    fontWeight: '300',
    color: COLORS.textPrimary,
    marginBottom: 48,
    letterSpacing: 2,
  },
  description: {
    fontSize: 18,
    lineHeight: 28,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 16,
  },
  footer: {
    alignItems: 'center',
  },
  button: {
    backgroundColor: COLORS.accent,
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 12,
  },
  buttonText: {
    color: COLORS.background,
    fontSize: 18,
    fontWeight: '500',
    textAlign: 'center',
  },
});
