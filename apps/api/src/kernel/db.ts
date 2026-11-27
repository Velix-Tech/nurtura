import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../db/schema';
import { UUID_RE } from './ids';

export type Db = NodePgDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

declare const tenantBrand: unique symbol;
declare const globalBrand: unique symbol;
/** A transaction with app.tenant_id set: the only way to touch tenant-owned tables (blueprint doc 04 §3). */
export type TenantTx = Tx & { readonly [tenantBrand]: true };
/** A transaction without tenant context: for global tables (identity) only. RLS hides all tenant rows. */
export type GlobalTx = Tx & { readonly [globalBrand]: true };
export type AnyTx = TenantTx | GlobalTx;

export class Database {
  readonly db: Db;

  constructor(readonly pool: Pool) {
    this.db = drizzle(pool, { schema });
  }

  static fromUrl(url: string): Database {
    return new Database(new Pool({ connectionString: url, max: 10, statement_timeout: 15_000 }));
  }

  inTenant<T>(tenantId: string, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
    if (!UUID_RE.test(tenantId)) throw new Error('inTenant requires a UUID tenant id');
    return this.db.transaction(async (tx) => {
      // Transaction-local: safe with pooled connections, never leaks into another request.
      await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
      return fn(tx as TenantTx);
    });
  }

  global<T>(fn: (tx: GlobalTx) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => fn(tx as GlobalTx));
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}

export const DATABASE = Symbol('DATABASE');
