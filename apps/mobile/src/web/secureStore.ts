/**
 * Web stand-in for `expo-secure-store`, which has no web implementation (every call throws).
 * Metro swaps it in for the real module on web only (metro.config.js).
 *
 * localStorage is what a browser offers, and it is where supabase-js keeps its session on web
 * anyway. No biometrics: `canUseBiometricAuthentication` is false, so the entry lock
 * (auth/appLock.ts) reports itself unavailable instead of storing a value it could not protect.
 */

export async function getItemAsync(key: string): Promise<string | null> {
  return localStorage.getItem(key);
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  localStorage.setItem(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  localStorage.removeItem(key);
}

export function canUseBiometricAuthentication(): boolean {
  return false;
}

export async function isAvailableAsync(): Promise<boolean> {
  return true;
}
