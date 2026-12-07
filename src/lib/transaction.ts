import type postgres from "postgres";

// postgres.js 3.4.8 types omit the SQL tag call signature from transaction clients.
export type TransactionTag = <T extends readonly (object | undefined)[] = postgres.Row[]>(
  template: TemplateStringsArray,
  ...parameters: readonly postgres.ParameterOrFragment<never>[]
) => postgres.PendingQuery<T>;

export function inTransaction<T>(db: postgres.Sql, run: (query: TransactionTag) => Promise<T>) {
  return db.begin((tx) => run(tx as postgres.TransactionSql & TransactionTag));
}
