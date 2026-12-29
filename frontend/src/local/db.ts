export type Statement = { statement: string; values: unknown[] }

export interface Db {
  query<T>(sql: string, values?: unknown[]): Promise<T[]>
  /** Runs every statement in one transaction. */
  write(statements: Statement[]): Promise<void>
}

/**
 * records: the server's last reply. outbox: changes it has not confirmed. attention: changes it did not take, kept
 * until the user decides.
 */
export const schema = `
CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (kind, id));
CREATE TABLE IF NOT EXISTS outbox (seq INTEGER PRIMARY KEY AUTOINCREMENT, op TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS attention (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`

export async function openPhoneDb(): Promise<Db> {
  const { CapacitorSQLite, SQLiteConnection } = await import('@capacitor-community/sqlite')
  const sqlite = new SQLiteConnection(CapacitorSQLite)
  // Closes native connections left open when the WebView reloads.
  await sqlite.checkConnectionsConsistency()
  const db = await sqlite.createConnection('bodydashboard', false, 'no-encryption', 1, false)
  await db.open()
  await db.execute(schema)
  return {
    query: async <T>(sql: string, values: unknown[] = []) =>
      ((await db.query(sql, values as never[])).values ?? []) as T[],
    write: async (statements) => {
      if (statements.length) await db.executeSet(statements, true)
    },
  }
}
