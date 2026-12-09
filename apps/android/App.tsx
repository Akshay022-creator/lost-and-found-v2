import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { api, loadToken, setToken } from './src/api';
import { getSessionUser, setSessionUser } from './src/session';
import { registerForPush } from './src/push';
import { colors } from './src/theme';
import LoginScreen from './src/screens/LoginScreen';
import BrowseScreen from './src/screens/BrowseScreen';
import DetailScreen from './src/screens/DetailScreen';
import ReportScreen from './src/screens/ReportScreen';
import ClaimsScreen from './src/screens/ClaimsScreen';
import AdminScreen from './src/screens/AdminScreen';
import ReceiptScreen from './src/screens/ReceiptScreen';

type Screen =
  | { name: 'browse' }
  | { name: 'detail'; id: string }
  | { name: 'report' }
  | { name: 'claims' }
  | { name: 'admin' }
  | { name: 'receipt'; id: string };

export default function App() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: 'browse' });

  useEffect(() => {
    void (async () => {
      const token = await loadToken();
      if (token) {
        try {
          const { user } = await api.me();
          setSessionUser(user);
          setIsAdmin(user?.role === 'admin');
          setSignedIn(Boolean(user));
        } catch {
          // Offline: keep the token and let the browse screen surface the error.
          setSignedIn(true);
        }
      }
      setReady(true);
      if (token) await registerForPush();
    })();
  }, []);

  const onSignedIn = useCallback(async () => {
    setSignedIn(true);
    setIsAdmin(getSessionUser()?.role === 'admin');
    setScreen({ name: 'browse' });
    await registerForPush();
  }, []);

  const signOut = useCallback(async () => {
    await setToken(null);
    setSessionUser(null);
    setSignedIn(false);
    setIsAdmin(false);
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

  const tabs: Array<{ name: Screen['name']; label: string }> = [
    { name: 'browse', label: 'Browse' },
    { name: 'report', label: 'Report' },
    { name: 'claims', label: 'Claims' },
  ];
  if (isAdmin) tabs.push({ name: 'admin', label: 'Admin' });

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />

      <View style={styles.body}>
        {screen.name === 'browse' && (
          <BrowseScreen onOpen={(id) => setScreen({ name: 'detail', id })} />
        )}
        {screen.name === 'detail' && (
          <DetailScreen
            id={screen.id}
            onBack={() => setScreen({ name: 'browse' })}
            onOpenReceipt={(id) => setScreen({ name: 'receipt', id })}
          />
        )}
        {screen.name === 'report' && <ReportScreen onDone={() => setScreen({ name: 'browse' })} />}
        {screen.name === 'claims' && <ClaimsScreen />}
        {screen.name === 'admin' && <AdminScreen />}
        {screen.name === 'receipt' && (
          <ReceiptScreen itemId={screen.id} onBack={() => setScreen({ name: 'detail', id: screen.id })} />
        )}
      </View>

      <View style={styles.tabs}>
        {tabs.map((tab) => (
          <Pressable
            key={tab.name}
            style={[styles.tab, screen.name === tab.name && styles.tabActive]}
            onPress={() => setScreen({ name: tab.name } as Screen)}
          >
            <Text style={[styles.tabText, screen.name === tab.name && styles.tabTextActive]}>
              {tab.label}
            </Text>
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
