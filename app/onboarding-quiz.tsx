import { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { useTheme } from '../contexts/ThemeContext';

// ─── Question config ────────────────────────────────────────────────────────
// IMPORTANT: questionId values here MUST match the ids the Edge Function
// `save-onboarding-profile` knows how to map. If you add/rename a question,
// update BOTH this file and supabase/functions/save-onboarding-profile/index.ts.

type ChoiceIntensityQuestion = {
  type: 'choice_intensity';
  questionId: string;
  optionA: string;
  optionB: string;
  prompt: string;
};

type SingleSelectQuestion = {
  type: 'single_select';
  questionId: string;
  prompt: string;
  options: { id: string; label: string }[];
};

type Question = ChoiceIntensityQuestion | SingleSelectQuestion;

const QUESTIONS: Question[] = [
  {
    type: 'choice_intensity',
    questionId: 'rhythm',
    optionA: 'Cuando algo me preocupa, necesito hablarlo ya.',
    optionB: 'Prefiero darle vueltas en mi cabeza antes de ponerlo en palabras.',
    prompt: '¿Cómo te sientes al enfrentarte a una situación que te preocupa?',
  },
  {
    type: 'choice_intensity',
    questionId: 'style',
    optionA: 'Prefiero que me hagan preguntas que me ayuden a pensar.',
    optionB: 'Prefiero simplemente poder escribir y que me escuchen, sin muchas preguntas.',
    prompt: '¿Qué tipo de interacción prefieres cuando necesitas hablar de algo?',
  },
  {
    type: 'choice_intensity',
    questionId: 'usage_pattern',
    optionA: 'Quiero un espacio para momentos puntuales de crisis o decisión.',
    optionB: 'Quiero un hábito diario de reflexión.',
    prompt: '¿En qué momento sientes que más necesitas este espacio?',
  },
  {
    type: 'single_select',
    questionId: 'focus_area',
    prompt: '¿Qué área te trae más seguido acá?',
    options: [
      { id: 'work_study', label: 'Trabajo o estudio' },
      { id: 'relationships', label: 'Vínculos' },
      { id: 'self_knowledge', label: 'Vos mismo / autoconocimiento' },
      { id: 'mood_anxiety', label: 'Ansiedad o estado de ánimo' },
    ],
  },
  {
    type: 'choice_intensity',
    questionId: 'tone',
    optionA: 'Prefiero un tono más directo y concreto.',
    optionB: 'Prefiero un tono más cálido y pausado.',
    prompt: '¿Qué tipo de tono te hace sentir más cómodo/a durante la conversación?',
  },
  {
    type: 'choice_intensity',
    questionId: 'depth',
    optionA: 'Me sirve que me repregunten si doy respuestas cortas.',
    optionB: 'Prefiero que respeten si no quiero profundizar en algo.',
    prompt: '¿Cómo te gustaría que manejara la profundidad de tus respuestas?',
  },
];

const ONBOARDING_DRAFT_KEY = 'noctumbra_onboarding_draft';

type ChoiceIntensityAnswer = {
  type: 'choice_intensity';
  questionId: string;
  selected: 'A' | 'B';
  intensity: number; // 1-5
};

type SingleSelectAnswer = {
  type: 'single_select';
  questionId: string;
  selectedOptionId: string;
};

type Answer = ChoiceIntensityAnswer | SingleSelectAnswer;

export default function OnboardingQuizScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [selectedOption, setSelectedOption] = useState<'A' | 'B' | null>(null);

  const question = QUESTIONS[step];
  const isLast = step === QUESTIONS.length - 1;

  async function persistAndContinue(newAnswers: Answer[]) {
    if (step < QUESTIONS.length - 1) {
      setAnswers(newAnswers);
      setSelectedOption(null);
      setStep(step + 1);
      return;
    }
    // Last question answered — persist draft and move to auth.
    await SecureStore.setItemAsync(ONBOARDING_DRAFT_KEY, JSON.stringify(newAnswers));
    router.push('/auth');
  }

  function handleChoiceIntensity(intensity: number) {
    if (!selectedOption || question.type !== 'choice_intensity') return;
    const newAnswers: Answer[] = [
      ...answers,
      { type: 'choice_intensity', questionId: question.questionId, selected: selectedOption, intensity },
    ];
    persistAndContinue(newAnswers);
  }

  function handleSingleSelect(optionId: string) {
    if (question.type !== 'single_select') return;
    const newAnswers: Answer[] = [
      ...answers,
      { type: 'single_select', questionId: question.questionId, selectedOptionId: optionId },
    ];
    persistAndContinue(newAnswers);
  }

  async function handleSkip() {
    // Persist whatever was answered so far (could be zero answers) — partial
    // signal is better than none, and the Edge Function tolerates a subset.
    if (answers.length > 0) {
      await SecureStore.setItemAsync(ONBOARDING_DRAFT_KEY, JSON.stringify(answers));
    }
    router.push('/auth');
  }

  const progress = (step + 1) / QUESTIONS.length;

  return (
    <View style={[styles.container, { backgroundColor: theme.background, paddingTop: insets.top + 24 }]}>
      <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
        <View style={[styles.progressFill, { backgroundColor: theme.accent, width: `${progress * 100}%` }]} />
      </View>

      <View style={styles.content}>
        {question.type === 'choice_intensity' ? (
          <>
          <Text style={[styles.prompt, { color: theme.textPrimary }]}>{question.prompt}</Text>
            <Pressable
              style={[
                styles.optionCard,
                { borderColor: theme.border, backgroundColor: theme.surface },
                selectedOption === 'A' && { backgroundColor: theme.accent, borderColor: theme.accent },
              ]}
              onPress={() => setSelectedOption('A')}>
              <Text style={[styles.optionText, { color: selectedOption === 'A' ? theme.background : theme.textPrimary }]}>
                {question.optionA}
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.optionCard,
                { borderColor: theme.border, backgroundColor: theme.surface },
                selectedOption === 'B' && { backgroundColor: theme.accent, borderColor: theme.accent },
              ]}
              onPress={() => setSelectedOption('B')}>
              <Text style={[styles.optionText, { color: selectedOption === 'B' ? theme.background : theme.textPrimary }]}>
                {question.optionB}
              </Text>
            </Pressable>

            {selectedOption && (
              <View style={[styles.intensityBox, { backgroundColor: theme.surfaceRaised }]}>
                <Text style={[styles.intensityLabel, { color: theme.textPrimary }]}>¿Cuánto te representa?</Text>
                <View style={styles.intensityRow}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Pressable
                      key={n}
                      style={[styles.intensityButton, { borderColor: theme.border }]}
                      onPress={() => handleChoiceIntensity(n)}>
                      <Text style={[styles.intensityButtonText, { color: theme.textPrimary }]}>{n}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </>
        ) : (
          <>
            <Text style={[styles.prompt, { color: theme.textPrimary }]}>{question.prompt}</Text>
            {question.options.map((opt) => (
              <Pressable
                key={opt.id}
                style={[styles.optionCard, { borderColor: theme.border, backgroundColor: theme.surface }]}
                onPress={() => handleSingleSelect(opt.id)}>
                <Text style={[styles.optionText, { color: theme.textPrimary }]}>{opt.label}</Text>
              </Pressable>
            ))}
          </>
        )}
      </View>

      <Pressable onPress={handleSkip} style={[styles.skip, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.skipText, { color: theme.textSecondary }]}>Saltear</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24 },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  content: { flex: 1, justifyContent: 'center', gap: 16 },
  prompt: { fontSize: 20, fontWeight: '600', marginBottom: 8, textAlign: 'center' },
  optionCard: { borderWidth: 1, borderRadius: 12, padding: 20 },
  optionText: { fontSize: 16, lineHeight: 22 },
  intensityBox: { borderRadius: 12, padding: 16, marginTop: 8 },
  intensityLabel: { fontSize: 14, fontWeight: '600', marginBottom: 12, textAlign: 'center' },
  intensityRow: { flexDirection: 'row', justifyContent: 'space-between' },
  intensityButton: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  intensityButtonText: { fontSize: 16, fontWeight: '600' },
  skip: { alignItems: 'center' },
  skipText: { fontSize: 14 },
});
