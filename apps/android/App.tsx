import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { loadToken, setToken } from './src/api';
import { registerForPush } from './src/push';
import { colors } from './src/theme';
import LoginScreen from './src/screens/LoginScreen';
import BrowseScreen from './src/screens/BrowseScreen';
import DetailScreen from './src/screens/DetailScreen';
import ReportScreen from './src/screens/ReportScreen';
import ClaimsScreen from './src/screens/ClaimsScreen';

type Screen =
  | { name: 'browse' }
  | { name: 'detail'; id: string }
  | { name: 'report' }
  | { name: 'claims' };

export default function App() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: 'browse' });

  useEffect(() => {
    void (async () => {
      const token = await loadToken();
      setSignedIn(Boolean(token));
      setReady(true);
      if (token) await registerForPush();
    })();
  }, []);

  const onSignedIn = useCallback(async () => {
    setSignedIn(true);
    setScreen({ name: 'browse' });
    await registerForPush();
  }, []);

  const signOut = useCallback(async () => {
    await setToken(null);
    setSignedIn(false);
  }, []);

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!signedIn) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="dark" />
        <LoginScreen onSignedIn={() => void onSignedIn()} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />

      <View style={styles.body}>
        {screen.name === 'browse' && (
          <BrowseScreen onOpen={(id) => setScreen({ name: 'detail', id })} />
        )}
        {screen.name === 'detail' && (
          <DetailScreen id={screen.id} onBack={() => setScreen({ name: 'browse' })} />
        )}
        {screen.name === 'report' && <ReportScreen onDone={() => setScreen({ name: 'browse' })} />}
        {screen.name === 'claims' && <ClaimsScreen />}
      </View>

      <View style={styles.tabs}>
        {([
          ['browse', 'Browse'],
          ['report', 'Report'],
          ['claims', 'My claims'],
        ] as const).map(([name, label]) => (
          <Pressable
            key={name}
            style={[styles.tab, screen.name === name && styles.tabActive]}
            onPress={() => setScreen({ name } as Screen)}
          >
            <Text style={[styles.tabText, screen.name === name && styles.tabTextActive]}>{label}</Text>
          </Pressable>
        ))}
        <Pressable style={styles.tab} onPress={() => void signOut()}>
          <Text style={styles.tabText}>Sign out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  body: { flex: 1 },
  tabs: {
    flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border,
    backgroundColor: colors.surface, paddingVertical: 6,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  tabActive: { backgroundColor: colors.brandSoft },
  tabText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  tabTextActive: { color: colors.brand },
});
