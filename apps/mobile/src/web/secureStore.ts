/**
 * Web stand-in for `expo-secure-store`, which has no web implementation (every call throws).
 * Metro swaps it in for the real module on web only (metro.config.js).
 *
 * localStorage is what a browser offers, and it is where supabase-js keeps its session on web
 * anyway. No biometrics: `canUseBiometricAuthentication` is false, so the entry lock
 * (auth/appLock.ts) reports itself unavailable instead of storing a value it could not protect.
 */

/*
 * Promises built with `new Promise`, not `async` functions with nothing to await (which the lint
 * rejects). Same behaviour either way, and it matters: localStorage throws when it is full or
 * switched off, and callers such as ThemeProvider handle that with `.catch()`, so the throw has
 * to arrive as a rejection rather than escape synchronously. The Promise constructor turns a
 * throw inside it into a rejection exactly as an async function does.
 */

export function getItemAsync(key: string): Promise<string | null> {
  return new Promise((resolve) => resolve(localStorage.getItem(key)));
}

export function setItemAsync(key: string, value: string): Promise<void> {
  return new Promise((resolve) => resolve(localStorage.setItem(key, value)));
}

export function deleteItemAsync(key: string): Promise<void> {
  return new Promise((resolve) => resolve(localStorage.removeItem(key)));
}

export function canUseBiometricAuthentication(): boolean {
  return false;
}

export function isAvailableAsync(): Promise<boolean> {
  return Promise.resolve(true);
}
