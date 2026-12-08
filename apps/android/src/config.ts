import Constants from 'expo-constants';

interface Extra {
  apiUrl?: string;
  enablePush?: boolean;
}

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/**
 * Base URL of the deployed API. Set `extra.apiUrl` in app.json, or override at
 * runtime with EXPO_PUBLIC_API_URL when testing against a preview deployment.
 */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ??
  extra.apiUrl ??
  'http://10.0.2.2:3000'
).replace(/\/$/, '');

/**
 * Push is off until an FCM project exists. Turning this on without
 * google-services.json and a development build will throw at startup.
 */
export const ENABLE_PUSH = process.env.EXPO_PUBLIC_ENABLE_PUSH === '1' || extra.enablePush === true;
