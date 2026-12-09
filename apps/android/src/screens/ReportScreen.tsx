import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '../api';
import { colors, radius } from '../theme';
import { BLOCKS, CATEGORIES, type ItemType } from '../shared';
import { getSessionUser } from '../session';

export default function ReportScreen({ onDone }: { onDone: () => void }) {
  const [type, setType] = useState<ItemType>('Found');
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [block, setBlock] = useState<string>(BLOCKS[0]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const user = getSessionUser();
    if (!user) {
      setError('Please sign in again — your session has expired.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await api.createItem({
        type, category, block, title, description, location,
        occurredOn: new Date().toISOString().slice(0, 10),
        contactEmail: user.email,
        isUrgent: false,
        photoUrls: [],
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit');
    } finally {
      setBusy(false);
    }
  };

  const Chip = ({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) => (
    <Pressable style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView style={styles.page} contentContainerStyle={{ gap: 10, paddingBottom: 40 }}>
      <Text style={styles.heading}>Report an item</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>Lost or found</Text>
      <View style={styles.chipRow}>
        {(['Lost', 'Found'] as ItemType[]).map((t) => (
          <Chip key={t} label={t} active={type === t} onPress={() => setType(t)} />
        ))}
      </View>

      <Text style={styles.label}>Campus block</Text>
      <View style={styles.chipRow}>
        {BLOCKS.map((b) => (
          <Chip key={b} label={b} active={block === b} onPress={() => setBlock(b)} />
        ))}
      </View>

      <Text style={styles.label}>Category</Text>
      <View style={styles.chipRow}>
        {CATEGORIES.map((c) => (
          <Chip key={c} label={c} active={category === c} onPress={() => setCategory(c)} />
        ))}
      </View>

      <TextInput style={styles.input} placeholder="What is the item?" value={title} onChangeText={setTitle} />
      <TextInput style={styles.input} placeholder="Exact location" value={location} onChangeText={setLocation} />
      <TextInput
        style={[styles.input, { height: 100 }]}
        multiline
        placeholder="Colour, brand, distinguishing marks."
        value={description}
        onChangeText={setDescription}
      />

      <Pressable style={styles.button} onPress={submit} disabled={busy}>
        <Text style={styles.buttonText}>{busy ? 'Submitting…' : 'Submit report'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  heading: { fontSize: 22, fontWeight: '700', color: colors.text, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', marginTop: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  input: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.sm, padding: 12, color: colors.text },
  button: { backgroundColor: colors.brand, borderRadius: radius.sm, padding: 14, alignItems: 'center', marginTop: 8 },
  buttonText: { color: '#fff', fontWeight: '700' },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft, padding: 10, borderRadius: radius.sm },
});
