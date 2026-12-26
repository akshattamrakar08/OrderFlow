/** Persisted-operation manifest: SHA-256 hash of the query text -> the query text. */
export type PersistedQueryManifest = Record<string, string>;

export interface PersistedQueryExtensions {
  persistedQuery?: { version?: number; sha256Hash?: string };
}
