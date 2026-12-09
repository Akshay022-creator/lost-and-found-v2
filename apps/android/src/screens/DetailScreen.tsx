import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '../api';
import { colors, radius } from '../theme';
import type { Item } from '../shared';

export default function DetailScreen({
  id,
  onBack,
  onOpenReceipt,
}: {
  id: string;
  onBack: () => void;
  onOpenReceipt?: (id: string) => void;
}) {
  const [item, setItem] = useState<Item | null>(null);
  const [proof, setProof] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        setItem((await api.item(id)) as Item);
      } catch (err) {
        setMessage(err instanceof Error ? err.message : 'Could not load item');
      }
    })();
  }, [id]);

  const claim = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await api.submitClaim({ itemId: id, proof: proof.trim() });
      setMessage('Claim submitted. The finder will review your proof.');
      setProof('');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not submit claim');
    } finally {
      setBusy(false);
    }
  };

  if (!item) {
    return (
      <View style={styles.center}>
        {message ? <Text style={styles.error}>{message}</Text> : <ActivityIndicator />}
      </View>
    );
  }

  const canClaim = item.type === 'Found' && item.status !== 'Returned';

  return (
    <ScrollView style={styles.page} contentContainerStyle={{ gap: 12, paddingBottom: 40 }}>
      <Pressable onPress={onBack}>
        <Text style={styles.back}>← Back</Text>
      </Pressable>

      <Text style={styles.badges}>{item.type} · {item.status} · {item.category}</Text>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.desc}>{item.description}</Text>

      <View style={styles.metaBox}>
        <Text style={styles.metaLine}>📍 {item.block} — {item.location}</Text>
        <Text style={styles.metaLine}>📅 {item.occurredOn}</Text>
        <Text style={styles.metaLine}>👤 {item.reportedByName ?? 'Campus member'}</Text>
      </View>

      {item.status === 'Returned' && onOpenReceipt ? (
        <Pressable style={styles.receiptButton} onPress={() => onOpenReceipt(item.id)}>
          <Text style={styles.receiptText}>View handover slip</Text>
        </Pressable>
      ) : null}

      {message ? <Text style={styles.notice}>{message}</Text> : null}

      {canClaim ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Claim this item</Text>
          <TextInput
            style={[styles.input, { height: 100 }]}
            multiline
            placeholder="Describe something only the owner would know."
            value={proof}
            onChangeText={setProof}
          />
          <Pressable style={styles.button} onPress={claim} disabled={busy}>
            <Text style={styles.buttonText}>{busy ? 'Submitting…' : 'Submit claim'}</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  back: { color: colors.brand, fontWeight: '600' },
  badges: { color: colors.muted, fontSize: 12, textTransform: 'uppercase', fontWeight: '700' },
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  desc: { fontSize: 15, color: colors.text, lineHeight: 22 },
  metaBox: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 6 },
  metaLine: { color: colors.muted, fontSize: 13 },
  label: { fontWeight: '700', color: colors.muted, fontSize: 12, textTransform: 'uppercase' },
  input: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.sm, padding: 12, color: colors.text },
  button: { backgroundColor: colors.brand, borderRadius: radius.sm, padding: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700' },
  notice: { backgroundColor: colors.warningSoft, color: colors.warning, padding: 10, borderRadius: radius.sm },
  receiptButton: { backgroundColor: colors.brandSoft, borderRadius: radius.sm, padding: 12, alignItems: 'center' },
  receiptText: { color: colors.brand, fontWeight: '700' },
  error: { color: colors.danger },
});
