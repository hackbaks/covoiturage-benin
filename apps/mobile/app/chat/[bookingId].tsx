import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiErrorMessage, quickMessages, reportMessage, sendMessage } from '../../src/api';
import type { Message } from '../../src/api/types';
import { mergeMessages, useChat } from '../../src/chat/useChat';
import { useAuth } from '../../src/auth/store';
import { formatTime } from '../../src/lib/datetime';
import { Banner, Body, Button, Loading, TextField } from '../../src/ui/kit';
import { radius, useTheme } from '../../src/ui/theme';
import { Text } from '../../src/ui/Text';
import { withUuidParams } from '../../src/ui/InvalidLink';

function Chat() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const t = useTheme();
  const me = useAuth((s) => s.user?.id);
  const qc = useQueryClient();
  const chat = useChat(bookingId);
  const quick = useQuery({ queryKey: ['quick-messages'], queryFn: quickMessages, staleTime: 3_600_000 });
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<Message>>(null);

  async function send(payload: { body?: string; predefinedKey?: string }) {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const m = await sendMessage(bookingId, payload);
      qc.setQueryData<Message[]>(['messages', bookingId], (old) => mergeMessages(old ?? [], [m]));
      setText('');
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setSending(false);
    }
  }

  function report(m: Message) {
    if (m.senderId === me) return;
    Alert.alert('Signaler ce message ?', 'L’équipe de modération l’examinera.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Signaler',
        style: 'destructive',
        onPress: () => reportMessage(m.id, 'Message inapproprié').then(() => Alert.alert('Merci', 'Le message a été signalé.'), (e) => Alert.alert('Erreur', apiErrorMessage(e))),
      },
    ]);
  }

  // Le serveur masque les numéros de téléphone écrits dans un message libre : on le dit clairement.
  const messages = chat.data ?? [];
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: t.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        {chat.isPending ? (
          <Loading />
        ) : (
          <FlatList
            ref={list}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: 16, gap: 8 }}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
            ListHeaderComponent={<Body small muted>Les échanges restent dans l’application : les numéros de téléphone écrits sont masqués.{chat.live ? '' : ' (mise à jour automatique)'}</Body>}
            ListEmptyComponent={<Body muted>Aucun message. Dis bonjour 👋</Body>}
            renderItem={({ item }) => {
              const mine = item.senderId === me;
              return (
                <Pressable
                  onLongPress={() => report(item)}
                  accessibilityHint={mine ? undefined : 'Appui long pour signaler ce message'}
                  style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', backgroundColor: mine ? t.primary : t.surface, borderColor: t.border, borderWidth: mine ? 0 : 1, borderRadius: radius, padding: 10 }}
                >
                  <Text style={{ color: mine ? t.onPrimary : t.text, fontSize: 16 }}>{item.body}</Text>
                  <Text style={{ color: mine ? t.onPrimary : t.muted, fontSize: 11, marginTop: 2, alignSelf: 'flex-end' }}>{formatTime(item.createdAt)}</Text>
                </Pressable>
              );
            }}
          />
        )}
        {chat.isError && !chat.data && <View style={{ padding: 16 }}><Banner>{apiErrorMessage(chat.error)}</Banner></View>}
        <View style={{ borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.surface, padding: 12, gap: 8 }}>
          {error && <Banner>{error}</Banner>}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
            {(quick.data ?? []).map((q) => (
              <Pressable key={q.key} accessibilityRole="button" onPress={() => send({ predefinedKey: q.key })} style={{ borderWidth: 1, borderColor: t.border, borderRadius: 999, paddingHorizontal: 12, minHeight: 40, justifyContent: 'center' }}>
                <Text style={{ color: t.text }}>{q.text}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <TextField label="Message" value={text} onChangeText={setText} placeholder="Écrire un message" maxLength={500} multiline />
          <Button title="Envoyer" onPress={() => send({ body: text })} disabled={!text.trim()} loading={sending} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(Chat, ['bookingId'], []);
