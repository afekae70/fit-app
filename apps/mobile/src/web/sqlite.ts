/**
 * Web stand-in for `expo-sqlite`, swapped in by metro.config.js on web only.
 *
 * expo-sqlite's own web build needs SharedArrayBuffer, which a page only gets when served with
 * COOP/COEP headers. Safari supports only the strict `require-corp` form, which also blocks every
 * cross-origin image without a CORP header, and a `single` web export gives EAS Hosting no way to
 * send the headers at all. sql.js needs none of that: SQLite in wasm, in memory, written to
 * IndexedDB after each change.
 *
 * Implements only what db/index.ts and db/provider.ts call: openDatabaseAsync, execAsync,
 * runAsync, getAllAsync, getFirstAsync.
 */

// The package's "browser" export condition, which Metro uses on web: no Node built-ins.
import initSqlJs, { type Database, type SqlValue } from 'sql.js';
// @ts-expect-error -- a wasm asset; Metro hands back its URL.
import wasmAsset from 'sql.js/dist/sql-wasm-browser.wasm';

type Params = SqlValue[] | Record<string, SqlValue>;

const IDB_NAME = 'justfit-sqlite';
const IDB_STORE = 'files';
const SAVE_DELAY_MS = 250;

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(IDB_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Opening IndexedDB failed'));
  });
}

async function idbRequest<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const conn = await idb();
  return new Promise((resolve, reject) => {
    const request = run(conn.transaction(IDB_STORE, mode).objectStore(IDB_STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function wasmUrl(): string {
  const asset = wasmAsset as unknown;
  if (typeof asset === 'string') return asset;
  if (asset && typeof asset === 'object' && 'uri' in asset) return String((asset as { uri: string }).uri);
  throw new Error('sql.js wasm asset did not resolve to a URL');
}

class WebSQLiteDatabase {
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private inTransaction = false;

  constructor(
    private readonly db: Database,
    private readonly name: string,
  ) {
    // A tab closed or backgrounded right after a write: save now rather than lose it.
    addEventListener('pagehide', () => this.flush());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.flush();
    });
  }

  /*
   * sql.js is synchronous; these keep expo-sqlite's promise API. Each is a `new Promise` rather
   * than an `async` method with nothing to await (which the lint rejects), with the same effect:
   * a bad statement throws inside the constructor and arrives as a rejection, as callers expect.
   */

  execAsync(sql: string): Promise<void> {
    return new Promise((resolve) => {
      if (/^\s*BEGIN\b/i.test(sql)) this.inTransaction = true;
      this.db.exec(sql);
      if (/^\s*(COMMIT|END|ROLLBACK)\b/i.test(sql)) this.inTransaction = false;
      this.scheduleSave();
      resolve();
    });
  }

  runAsync(sql: string, params: Params = []): Promise<void> {
    return new Promise((resolve) => {
      this.db.run(sql, params);
      this.scheduleSave();
      resolve();
    });
  }

  getAllAsync<T>(sql: string, params: Params = []): Promise<T[]> {
    return new Promise((resolve) => resolve(this.getAll<T>(sql, params)));
  }

  private getAll<T>(sql: string, params: Params): T[] {
    const statement = this.db.prepare(sql, params);
    try {
      const rows: T[] = [];
      while (statement.step()) rows.push(statement.getAsObject() as T);
      return rows;
    } finally {
      statement.free();
    }
  }

  async getFirstAsync<T>(sql: string, params: Params = []): Promise<T | null> {
    return (await this.getAllAsync<T>(sql, params))[0] ?? null;
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), SAVE_DELAY_MS);
  }

  private flush(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    // export() throws while a write transaction is open (a migration's BEGIN..COMMIT): try again after.
    if (this.inTransaction) return this.scheduleSave();
    const bytes = this.db.export();
    void idbRequest('readwrite', (store) => store.put(bytes, this.name)).catch((error: unknown) => {
      console.error('Saving the local database failed', error);
    });
  }
}

export type SQLiteDatabase = WebSQLiteDatabase;
export type SQLiteBindParams = Params;

export async function openDatabaseAsync(name: string): Promise<WebSQLiteDatabase> {
  const [SQL, saved] = await Promise.all([
    initSqlJs({ locateFile: wasmUrl }),
    // IDBObjectStore#get is typed `any`; what was put there is the bytes from db.export().
    idbRequest<Uint8Array | undefined>(
      'readonly',
      (store) => store.get(name) as IDBRequest<Uint8Array | undefined>,
    ),
  ]);
  return new WebSQLiteDatabase(new SQL.Database(saved), name);
}
