import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '../api';
import { colors, radius } from '../theme';
import type { Item } from '../shared';

export default function BrowseScreen({ onOpen }: { onOpen: (id: string) => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.items({ q: q || undefined, limit: 30 });
      setItems(data.items as Item[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load items');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load('');
  }, [load]);

  return (
    <View style={styles.page}>
      <TextInput
        style={styles.search}
        placeholder="Search title or description…"
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => void load(query)}
        returnKeyType="search"
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load(query)} />}
        contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
        ListEmptyComponent={
          loading ? null : <Text style={styles.empty}>Nothing here yet.</Text>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => onOpen(item.id)}>
            <View style={styles.row}>
              <Text style={[styles.badge, item.type === 'Lost' ? styles.badgeLost : styles.badgeFound]}>
                {item.type}
              </Text>
              <Text style={styles.badgeNeutral}>{item.status}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.desc} numberOfLines={2}>{item.description}</Text>
            <Text style={styles.meta}>📍 {item.block} · 📅 {item.occurredOn}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  search: {
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1,
    borderRadius: radius.sm, padding: 12, marginBottom: 12, color: colors.text,
  },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 14, gap: 6 },
  row: { flexDirection: 'row', gap: 8 },
  badge: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  badgeLost: { backgroundColor: colors.dangerSoft, color: colors.danger },
  badgeFound: { backgroundColor: colors.brandSoft, color: colors.brand },
  badgeNeutral: { fontSize: 11, fontWeight: '700', color: colors.muted, backgroundColor: colors.bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  desc: { color: colors.muted, fontSize: 13 },
  meta: { color: colors.muted, fontSize: 12 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40 },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft, padding: 10, borderRadius: radius.sm, marginBottom: 10 },
});
