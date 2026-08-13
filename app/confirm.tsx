import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';

export default function AuthConfirmScreen() {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#534AB7" />
      <Text style={styles.text}>Verificando tu cuenta...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D1117',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  text: {
    color: '#A09DC0',
    fontSize: 16,
  },
});
