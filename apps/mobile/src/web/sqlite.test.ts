/**
 * The web database stand-in, on the real sql.js wasm and a minimal in-memory IndexedDB.
 *
 * Covers what can go silently wrong: a save (sql.js `export()`) switching foreign keys off, which
 * would quietly stop ON DELETE CASCADE; a save attempted inside a transaction, where export()
 * throws; and a saved database not coming back on the next open.
 */

import { createRequire } from 'node:module';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);

vi.mock('sql.js/dist/sql-wasm-browser.wasm', () => ({
  default: require.resolve('sql.js/dist/sql-wasm.wasm'),
}));

const listeners = new Map<string, () => void>();
const files = new Map<string, unknown>();

function request<T>(result: () => T) {
  const req: { result?: T; onsuccess?: () => void; onupgradeneeded?: () => void; error: null } = {
    error: null,
  };
  setTimeout(() => {
    req.result = result();
    req.onsuccess?.();
  });
  return req;
}

const store = {
  get: (key: string) => request(() => files.get(key)),
  put: (value: unknown, key: string) => request(() => void files.set(key, value)),
};

vi.stubGlobal('indexedDB', {
  open: () => request(() => ({ transaction: () => ({ objectStore: () => store }) })),
});
vi.stubGlobal('addEventListener', (type: string, fn: () => void) => listeners.set(type, fn));
vi.stubGlobal('document', { addEventListener: () => undefined, visibilityState: 'visible' });

const { openDatabaseAsync } = await import('./sqlite.js');

async function flushAndWait() {
  listeners.get('pagehide')!();
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe('web sqlite stand-in', () => {
  beforeEach(() => files.clear());

  it('keeps foreign keys on after a save, and reopens what it saved', async () => {
    const db = await openDatabaseAsync('test.db');
    await db.execAsync(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE parent (id TEXT PRIMARY KEY);
      CREATE TABLE child (id TEXT PRIMARY KEY, parent_id TEXT REFERENCES parent(id) ON DELETE CASCADE);
    `);
    await db.runAsync('INSERT INTO parent VALUES (?)', ['p']);
    await db.runAsync('INSERT INTO child VALUES (?, ?)', ['c', 'p']);
    await flushAndWait();

    expect(await db.getFirstAsync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
    await db.runAsync('DELETE FROM parent WHERE id = ?', ['p']);
    expect(await db.getAllAsync('SELECT * FROM child')).toEqual([]);

    await db.runAsync('INSERT INTO parent VALUES (?)', ['q']);
    await flushAndWait();
    const reopened = await openDatabaseAsync('test.db');
    expect(await reopened.getAllAsync('SELECT id FROM parent')).toEqual([{ id: 'q' }]);
  });

  it('does not save in the middle of a transaction', async () => {
    const db = await openDatabaseAsync('tx.db');
    await db.execAsync('CREATE TABLE t (v INTEGER);');
    await db.execAsync('BEGIN;');
    await db.runAsync('INSERT INTO t VALUES (1)');
    await flushAndWait();
    await db.execAsync('COMMIT;');
    expect(await db.getAllAsync('SELECT v FROM t')).toEqual([{ v: 1 }]);
  });

  // sql.js throws synchronously. expo-sqlite reports a bad statement as a rejected promise, and
  // callers chain `.catch()` on that, so the throw must never escape the call itself.
  it('reports a bad statement as a rejected promise, never a synchronous throw', async () => {
    const db = await openDatabaseAsync('bad.db');
    let exec: Promise<void> | undefined;
    let run: Promise<void> | undefined;
    let all: Promise<unknown[]> | undefined;
    expect(() => {
      exec = db.execAsync('NOT SQL;');
      run = db.runAsync('INSERT INTO missing VALUES (1)');
      all = db.getAllAsync('SELECT * FROM missing');
    }).not.toThrow();
    await expect(exec).rejects.toThrow(/syntax error/);
    await expect(run).rejects.toThrow(/no such table/);
    await expect(all).rejects.toThrow(/no such table/);
  });
});
