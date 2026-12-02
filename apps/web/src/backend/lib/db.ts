import type { BatchItem } from "drizzle-orm/batch"
import { drizzle } from "drizzle-orm/d1"

import * as schema from "../db/schema"

export function createDb(env: Env) {
  return drizzle(env.DB, { schema })
}

export type Database = ReturnType<typeof createDb>

export async function runBatch(
  db: Database,
  statements: BatchItem<"sqlite">[]
) {
  // workerd D1 batches share one SQLite variable budget across the batch.
  for (const part of chunk(statements, statementsPerBatch())) {
    const [first, ...rest] = part
    if (!first) continue
    await db.batch([first, ...rest])
  }
}

export function chunk<T>(values: T[], size: number): T[][] {
  const out: T[][] = []
  for (let offset = 0; offset < values.length; offset += size) {
    out.push(values.slice(offset, offset + size))
  }
  return out
}

// D1 allows about 100 bound parameters per statement; stay under for multi-row inserts.
export function rowsPerInsert(columns: number, maxParams = 80) {
  return Math.max(1, Math.floor(maxParams / Math.max(1, columns)))
}

export function columnCount(row: object | undefined) {
  return Math.max(1, row ? Object.keys(row).length : 1)
}

// Keep total bound params per batch comfortably under SQLite's ~999 ceiling.
export function statementsPerBatch(maxParamsPerStatement = 80) {
  return Math.max(1, Math.floor(400 / maxParamsPerStatement))
}
