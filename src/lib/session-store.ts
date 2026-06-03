/**
 * session-store.ts — IndexedDB-backed session cache for the parsed world.
 *
 * WHY IndexedDB and not sessionStorage/localStorage:
 *   - A 256×256 world can produce a world.json of ~80MB once stringified.
 *   - sessionStorage and localStorage are capped at ~5–10MB per origin (browser-
 *     dependent) and would fail silently or throw QuotaExceededError for large saves.
 *   - IndexedDB has no hard size limit enforced by the spec (subject to disk quota).
 *   - We avoid idb-keyval (would add a dependency) in favour of a minimal wrapper
 *     over the native IndexedDB API — the surface we need is tiny (get / put / clear).
 *
 * PRIVACY: the cached data is stored locally on this device only. It is never
 * transmitted to any server. The cache entry is cleared when the user clicks
 * "Load another save" or uploads a new file. It is NOT a persistent user profile —
 * it is a session continuation aid so that a hard reload during a dashboard session
 * does not force a re-upload.
 *
 * SEMANTICS: one entry per origin, keyed by CACHE_KEY. A new upload overwrites the
 * existing entry (no accumulation). Clearing is explicit (reset action) or implicit
 * (new upload before clear also overwrites). No expiry is enforced — the entry
 * persists until cleared or until the browser evicts storage under pressure.
 *
 * ERROR HANDLING: all async functions catch IDB errors and resolve to null / void
 * rather than throwing. Callers fall back to the current in-memory-only behaviour.
 */

const DB_NAME = "beaverscan-session";
const DB_VERSION = 1;
const STORE_NAME = "world-cache";
const CACHE_KEY = "current-session";

/** Shape of the record stored in IDB. */
export interface SessionRecord {
  /** Serialised ParseResult.world (WorldFile). */
  worldJson: string;
  /** Original filename shown in the UI. */
  fileName: string;
  /**
   * Serialised VersionInfo object (ParseResult.version).
   * Kept as JSON string to avoid needing a Zod schema for round-tripping.
   */
  versionJson: string;
  /** Non-fatal warnings from the parse pipeline. */
  warnings: string[];
}

// ---------------------------------------------------------------------------
// DB lifecycle — lazily opened, singleton promise.
// ---------------------------------------------------------------------------

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise !== null) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      // Called when DB is created or version bumped.
      // Create the object store if it does not exist yet.
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return dbPromise;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Persists the session record to IndexedDB.
 * Overwrites any existing entry for this origin.
 * Silently swallows IDB errors — callers do not need to handle them.
 */
export async function persistSession(record: SessionRecord): Promise<void> {
  if (typeof indexedDB === "undefined") return; // SSR guard
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record, CACHE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IDB unavailable (private browsing, quota exceeded, etc.) — ignore.
  }
}

/**
 * Retrieves the persisted session record, or null if none exists.
 * Silently returns null on any IDB error.
 */
export async function loadSession(): Promise<SessionRecord | null> {
  if (typeof indexedDB === "undefined") return null; // SSR guard
  try {
    const db = await openDB();
    return await new Promise<SessionRecord | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(CACHE_KEY);
      req.onsuccess = () => {
        const value: unknown = req.result;
        if (
          value !== null &&
          value !== undefined &&
          typeof value === "object" &&
          "worldJson" in value &&
          "fileName" in value &&
          "versionJson" in value &&
          "warnings" in value
        ) {
          resolve(value as SessionRecord);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Removes the session record from IndexedDB.
 * Called when the user loads a new save ("Load another save") or on reset.
 * Silently swallows IDB errors.
 */
export async function clearSession(): Promise<void> {
  if (typeof indexedDB === "undefined") return; // SSR guard
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(CACHE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IDB unavailable — ignore.
  }
}
