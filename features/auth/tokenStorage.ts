import * as SecureStore from 'expo-secure-store';
import type { SecureSession } from './types';

const SESSION_KEY = 'ajax.auth.refresh-session';

export async function getSecureSession(): Promise<SecureSession | null> {
  try {
    const value = await SecureStore.getItemAsync(SESSION_KEY);
    if (!value) return null;

    const parsed = JSON.parse(value) as Partial<SecureSession>;
    if (
      typeof parsed.refreshToken !== 'string' ||
      typeof parsed.idempotencyKey !== 'string'
    ) {
      await clearSecureSession();
      return null;
    }
    return parsed as SecureSession;
  } catch {
    await clearSecureSession();
    return null;
  }
}

export async function setSecureSession(session: SecureSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function clearSecureSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

