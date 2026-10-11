import { useState } from 'react';
import { Button, StyleSheet, Text, TextInput, View } from 'react-native';
import { isValidPhone } from '@/lib/phone';

/** Premier écran : saisie du numéro de téléphone (envoi de l'OTP à brancher sur l'API). */
export default function PhoneScreen() {
  const [phone, setPhone] = useState('');
  const valid = isValidPhone(phone);

  return (
    <View style={styles.container}>
      <Text style={styles.tagline}>Tu vas quelque part ? Ne fais pas forcément le trajet seul.</Text>
      <TextInput
        style={styles.input}
        keyboardType="phone-pad"
        placeholder="+229 ..."
        value={phone}
        onChangeText={setPhone}
        accessibilityLabel="Numéro de téléphone"
      />
      <Button title="Recevoir mon code" disabled={!valid} onPress={() => {}} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 16, justifyContent: 'center' },
  tagline: { fontSize: 16 },
  input: { borderWidth: 1, borderColor: '#999', borderRadius: 8, padding: 12, fontSize: 16 },
});
