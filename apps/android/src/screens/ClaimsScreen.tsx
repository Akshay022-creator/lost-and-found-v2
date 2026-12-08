import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { colors, radius } from '../theme';
import type { Claim } from '../shared';

export default function ClaimsScreen() {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const data = await api.myClaims();
        setClaims(data.claims as Claim[]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load claims');
      }
    })();
  }, []);

  return (
    <View style={styles.page}>
      <Text style={styles.heading}>My claims</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={claims}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
        ListEmptyComponent={<Text style={styles.empty}>No claims yet.</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.title}>{item.itemTitle ?? 'Item'}</Text>
              <Text style={styles.status}>{item.status}</Text>
            </View>
            <Text style={styles.proof}>{item.proof}</Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  heading: { fontSize: 22, fontWeight: '700', color: colors.text, marginBottom: 12 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 14, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  title: { fontWeight: '600', color: colors.text, flexShrink: 1 },
  status: { fontSize: 11, fontWeight: '700', color: colors.muted, textTransform: 'uppercase' },
  proof: { color: colors.muted, fontSize: 13 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40 },
  error: { color: colors.danger, marginBottom: 10 },
});
