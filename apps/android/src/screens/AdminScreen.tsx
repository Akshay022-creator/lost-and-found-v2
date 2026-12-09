import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { colors, radius } from '../theme';
import type { AdminStats, Claim } from '../shared';

export default function AdminScreen() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, c] = await Promise.all([api.adminStats(), api.adminClaims()]);
      setStats(s);
      setClaims(c.claims.filter((claim) => claim.status === 'Pending'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (claimId: string, action: 'approve' | 'reject') => {
    try {
      if (action === 'approve') await api.approveClaim(claimId);
      else await api.rejectClaim(claimId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const stat = (value: string | number, label: string) => (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{String(value)}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );

  return (
    <View style={styles.page}>
      <Text style={styles.heading}>Admin</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading && !stats ? <ActivityIndicator /> : null}

      {stats ? (
        <View style={styles.statGrid}>
          {stat(stats.items.total, 'Items')}
          {stat(stats.items.open, 'Open')}
          {stat(stats.items.returned, 'Returned')}
          {stat(stats.claims.pending, 'Claims')}
          {stat(stats.users, 'Users')}
          {stat(stats.medianDaysToReturn ?? '—', 'Median days')}
        </View>
      ) : null}

      <Text style={styles.subheading}>Claims to review</Text>
      <FlatList
        data={claims}
        keyExtractor={(claim) => claim.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
        ListEmptyComponent={<Text style={styles.empty}>Nothing waiting.</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.title}>{item.itemTitle || 'Item'}</Text>
            <Text style={styles.meta}>{item.userName} · {item.proof}</Text>
            <View style={styles.row}>
              <Pressable style={[styles.btn, styles.approve]} onPress={() => void act(item.id, 'approve')}>
                <Text style={styles.btnText}>Accept</Text>
              </Pressable>
              <Pressable style={[styles.btn, styles.reject]} onPress={() => void act(item.id, 'reject')}>
                <Text style={[styles.btnText, { color: colors.danger }]}>Reject</Text>
              </Pressable>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  heading: { fontSize: 22, fontWeight: '700', color: colors.text, marginBottom: 12 },
  subheading: { fontSize: 14, fontWeight: '700', color: colors.muted, marginTop: 18, marginBottom: 8, textTransform: 'uppercase' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexBasis: '31%', flexGrow: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 10 },
  statValue: { fontSize: 20, fontWeight: '700', color: colors.text },
  statLabel: { fontSize: 11, color: colors.muted, textTransform: 'uppercase' },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 14, gap: 6 },
  title: { fontWeight: '700', color: colors.text },
  meta: { color: colors.muted, fontSize: 13 },
  row: { flexDirection: 'row', gap: 8, marginTop: 6 },
  btn: { flex: 1, padding: 10, borderRadius: radius.sm, alignItems: 'center' },
  approve: { backgroundColor: colors.successSoft },
  reject: { backgroundColor: colors.dangerSoft },
  btnText: { fontWeight: '700', color: colors.success },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 24 },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft, padding: 10, borderRadius: radius.sm, marginBottom: 10 },
});
