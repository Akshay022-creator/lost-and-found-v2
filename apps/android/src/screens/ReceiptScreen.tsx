import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { API_URL } from '../config';
import { colors, radius } from '../theme';
import type { Handover } from '../shared';

export default function ReceiptScreen({ itemId, onBack }: { itemId: string; onBack: () => void }) {
  const [data, setData] = useState<Handover | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setData(await api.handover(itemId));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load the slip');
      }
    })();
  }, [itemId]);

  if (error) {
    return (
      <View style={styles.page}>
        <Pressable onPress={onBack}><Text style={styles.back}>← Back</Text></Pressable>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  const verifyUrl = `${API_URL}/?verify=${data.handoverCode}`;

  return (
    <ScrollView style={styles.page} contentContainerStyle={{ gap: 8, paddingBottom: 40 }}>
      <Pressable onPress={onBack}><Text style={styles.back}>← Back</Text></Pressable>

      <Text style={styles.heading}>Handover slip</Text>
      <Text style={styles.sub}>Campus Lost &amp; Found · official record</Text>

      <View style={styles.card}>
        <Row label="Slip number" value={data.slipNumber} />
        <Row label="Item" value={data.item.title} />
        <Row label="Category" value={data.item.category} />
        <Row label="Block" value={data.item.block} />
        <Row label="Released to" value={data.claimant.name} />
      </View>

      <View style={styles.codeCard}>
        <Text style={styles.codeLabel}>Verification code</Text>
        <Text style={styles.code}>{data.handoverCode}</Text>
        <Text style={styles.codeHint}>Confirm this slip at {verifyUrl}</Text>
      </View>
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.rowItem}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  back: { color: colors.brand, fontWeight: '600', marginBottom: 8 },
  heading: { fontSize: 22, fontWeight: '700', color: colors.text },
  sub: { color: colors.muted, marginBottom: 8 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 14 },
  rowItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { fontSize: 11, color: colors.muted, textTransform: 'uppercase', fontWeight: '700' },
  rowValue: { fontSize: 15, color: colors.text, marginTop: 2 },
  codeCard: { backgroundColor: colors.brandSoft, borderRadius: radius.md, padding: 16, alignItems: 'center', gap: 4 },
  codeLabel: { fontSize: 11, color: colors.brand, textTransform: 'uppercase', fontWeight: '700' },
  code: { fontSize: 26, fontWeight: '800', letterSpacing: 4, color: colors.text },
  codeHint: { fontSize: 11, color: colors.muted, textAlign: 'center' },
  error: { color: colors.danger },
});
