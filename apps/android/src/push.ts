import * as Notifications from 'expo-notifications';
import { api } from './api';
import { ENABLE_PUSH } from './config';

/**
 * Registers the device for push and hands the token to the API.
 *
 * Deliberately a no-op until ENABLE_PUSH is set: since Expo SDK 53, Android
 * remote push requires a development build with FCM credentials, so this throws
 * inside Expo Go. See docs/DECISIONS.md before switching it on.
 */
export async function registerForPush(): Promise<string | null> {
  if (!ENABLE_PUSH) return null;

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== 'granted') return null;

  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  const token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;

  try {
    await api.registerDevice(token);
  } catch {
    // Registration failure must never block sign-in.
  }
  return token;
}
