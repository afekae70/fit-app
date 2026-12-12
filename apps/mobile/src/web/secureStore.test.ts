/**
 * The web stand-in for expo-secure-store, over a stubbed localStorage.
 *
 * The part worth pinning down: localStorage throws when it is full or switched off, and callers
 * (ThemeProvider among them) handle that with `.catch()`. So a throw must come back as a rejected
 * promise, never escape the call synchronously.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { deleteItemAsync, getItemAsync, isAvailableAsync, setItemAsync } from './secureStore.js';

function stubStorage(overrides: Partial<Storage> = {}) {
  const items = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    ...overrides,
  });
}

describe('web secure store', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stores, reads back and deletes a value', async () => {
    stubStorage();
    await setItemAsync('k', 'v');
    expect(await getItemAsync('k')).toBe('v');
    await deleteItemAsync('k');
    expect(await getItemAsync('k')).toBeNull();
    expect(await isAvailableAsync()).toBe(true);
  });

  it('turns a storage failure into a rejection, not a synchronous throw', async () => {
    const full = new Error('QuotaExceededError');
    stubStorage({
      setItem: () => {
        throw full;
      },
      getItem: () => {
        throw full;
      },
    });
    let write: Promise<void> | undefined;
    let read: Promise<string | null> | undefined;
    expect(() => {
      write = setItemAsync('k', 'v');
      read = getItemAsync('k');
    }).not.toThrow();
    await expect(write).rejects.toBe(full);
    await expect(read).rejects.toBe(full);
  });
});
