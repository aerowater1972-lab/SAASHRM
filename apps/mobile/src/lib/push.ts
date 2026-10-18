import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from '@/lib/api';

// Tampilkan notifikasi push walau app sedang foreground.
Notifications.setNotificationHandler({
  handleNotification: async () =>
    ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }) as any,
});

/**
 * G2 parity (Talenta push notification): daftarkan Expo push token ke
 * POST /ess/push-tokens. Selalu best-effort — kegagalan (Expo Go tanpa
 * projectId, offline, permission ditolak) TIDAK boleh menjatuhkan app.
 */
export async function registerForPushNotifications(): Promise<string | null> {
  try {
    // Push token hanya valid di perangkat fisik (simulator tidak menghasilkan token).
    if (!Device.isDevice) return null;

    const { status: existing } = await Notifications.getPermissionsAsync();
    let status = existing;
    if (existing !== 'granted') {
      const request = await Notifications.requestPermissionsAsync();
      status = request.status;
    }
    if (status !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const token = tokenResponse.data;
    const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';

    await api.post('/ess/push-tokens', { token, platform });
    return token;
  } catch (err) {
    console.warn('[push] registrasi dilewati:', (err as Error)?.message);
    return null;
  }
}

/** Cabut token saat logout (best-effort). */
export async function unregisterPushToken(token: string | null): Promise<void> {
  if (!token) return;
  try {
    await api.delete(`/ess/push-tokens/${encodeURIComponent(token)}`);
  } catch {
    // abaikan
  }
}
