import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SupabaseClients } from "../lib/supabase.js";
import type { ProfileResponse } from "../types/domain.js";

type Row = Record<string, unknown>;

export interface InMemoryDb {
  profiles: ProfileResponse[];
  tasks: Row[];
  user_settings: Row[];
  telemetry_samples: Row[];
  billing_webhook_events: Row[];
}

export interface MockAuthTokenEntry {
  id: string;
  email: string;
  user_metadata?: Record<string, unknown>;
}

class InMemoryQueryBuilder {
  private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private payload: unknown = null;
  private upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  private filters: Array<(row: Row) => boolean> = [];
  private orders: Array<{ col: string; ascending: boolean }> = [];
  private rangeSlice: { from: number; to: number } | null = null;
  private mode: "many" | "single" | "maybeSingle" = "many";

  constructor(
    private readonly db: InMemoryDb,
    private readonly table: keyof InMemoryDb,
  ) {}

  select(_cols?: string) {
    return this;
  }

  insert(rows: Row | Row[]) {
    this.op = "insert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  upsert(
    rows: Row | Row[],
    opts: { onConflict?: string; ignoreDuplicates?: boolean } = {},
  ) {
    this.op = "upsert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    this.upsertOpts = opts;
    return this;
  }

  update(patch: Row) {
    this.op = "update";
    this.payload = patch;
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push((r) => r[col] === val);
    return this;
  }

  ilike(col: string, val: string) {
    const target = val.toLowerCase();
    this.filters.push(
      (r) => typeof r[col] === "string" && (r[col] as string).toLowerCase() === target,
    );
    return this;
  }

  gt(col: string, val: unknown) {
    this.filters.push((r) => (r[col] as string | number) > (val as string | number));
    return this;
  }

  lt(col: string, val: unknown) {
    this.filters.push((r) => (r[col] as string | number) < (val as string | number));
    return this;
  }

  gte(col: string, val: unknown) {
    this.filters.push((r) => (r[col] as string | number) >= (val as string | number));
    return this;
  }

  order(col: string, opts: { ascending?: boolean } = {}) {
    this.orders.push({ col, ascending: opts.ascending ?? true });
    return this;
  }

  range(from: number, to: number) {
    this.rangeSlice = { from, to };
    return this;
  }

  returns<T>() {
    return this as unknown as PromiseLike<{ data: T | null; error: null | { code?: string; message: string } }>;
  }

  single<T>() {
    this.mode = "single";
    return this.execute() as Promise<{ data: T | null; error: null | { code?: string; message: string } }>;
  }

  maybeSingle<T>() {
    this.mode = "maybeSingle";
    return this.execute() as Promise<{ data: T | null; error: null | { code?: string; message: string } }>;
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?:
      | ((value: { data: unknown; error: null | { code?: string; message: string } }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }

  private getTable(): Row[] {
    return this.db[this.table] as unknown as Row[];
  }

  private matches(row: Row): boolean {
    return this.filters.every((fn) => fn(row));
  }

  private applySort(rows: Row[]): Row[] {
    if (!this.orders.length) return rows;
    return [...rows].sort((a, b) => {
      for (const { col, ascending } of this.orders) {
        const av = a[col] as string | number;
        const bv = b[col] as string | number;
        if (av === bv) continue;
        const cmp = av < bv ? -1 : 1;
        return ascending ? cmp : -cmp;
      }
      return 0;
    });
  }

  private finish(rows: Row[]) {
    const cloned = rows.map((r) => structuredClone(r));
    if (this.mode === "single") {
      if (cloned.length !== 1) {
        return {
          data: null,
          error: { code: "PGRST116", message: "Row not found" },
        };
      }
      return { data: cloned[0], error: null };
    }
    if (this.mode === "maybeSingle") {
      return { data: cloned[0] ?? null, error: null };
    }
    return { data: cloned, error: null };
  }

  private async execute() {
    const table = this.getTable();
    const nowIso = new Date().toISOString();

    if (this.op === "select") {
      let matched = this.applySort(table.filter((r) => this.matches(r)));
      if (this.rangeSlice) {
        matched = matched.slice(this.rangeSlice.from, this.rangeSlice.to + 1);
      }
      return this.finish(matched);
    }

    if (this.op === "insert") {
      const incoming = this.payload as Row[];
      const inserted: Row[] = [];
      for (const raw of incoming) {
        if (
          this.table === "billing_webhook_events" &&
          table.some((r) => r.provider_event_id === raw.provider_event_id)
        ) {
          return {
            data: null,
            error: { code: "23505", message: "Duplicate key" },
          };
        }
        const row: Row = {
          id: raw.id ?? crypto.randomUUID(),
          created_at: nowIso,
          updated_at: nowIso,
          ...raw,
        };
        table.push(row);
        inserted.push(row);
      }
      return this.finish(inserted);
    }

    if (this.op === "upsert") {
      const incoming = this.payload as Row[];
      const conflictCols = (this.upsertOpts.onConflict ?? "id")
        .split(",")
        .map((c) => c.trim());
      const affected: Row[] = [];

      for (const raw of incoming) {
        const existingIdx = table.findIndex((existing) =>
          conflictCols.every((c) => existing[c] === raw[c]),
        );

        if (existingIdx >= 0) {
          if (this.upsertOpts.ignoreDuplicates) {
            continue;
          }
          table[existingIdx] = {
            ...table[existingIdx],
            ...raw,
            updated_at: nowIso,
          };
          affected.push(table[existingIdx]);
        } else {
          const row: Row = {
            id: raw.id ?? crypto.randomUUID(),
            created_at: nowIso,
            updated_at: nowIso,
            ...raw,
          };
          table.push(row);
          affected.push(row);
        }
      }
      return this.finish(affected);
    }

    if (this.op === "update") {
      const patch = this.payload as Row;
      const updated: Row[] = [];
      for (let i = 0; i < table.length; i++) {
        if (this.matches(table[i])) {
          table[i] = { ...table[i], ...patch, updated_at: nowIso };
          updated.push(table[i]);
        }
      }
      return this.finish(updated);
    }

    if (this.op === "delete") {
      const deleted: Row[] = [];
      for (let i = table.length - 1; i >= 0; i--) {
        if (this.matches(table[i])) {
          deleted.push(table[i]);
          table.splice(i, 1);
        }
      }
      return this.finish(deleted);
    }

    return this.finish([]);
  }
}

export function createMockSupabase(options?: {
  tokens?: Record<string, MockAuthTokenEntry>;
  db?: Partial<InMemoryDb>;
}): { clients: SupabaseClients; db: InMemoryDb; tokens: Record<string, MockAuthTokenEntry> } {
  const db: InMemoryDb = {
    profiles: options?.db?.profiles ? structuredClone(options.db.profiles) : [],
    tasks: options?.db?.tasks ? structuredClone(options.db.tasks) : [],
    user_settings: options?.db?.user_settings
      ? structuredClone(options.db.user_settings)
      : [],
    telemetry_samples: options?.db?.telemetry_samples
      ? structuredClone(options.db.telemetry_samples)
      : [],
    billing_webhook_events: options?.db?.billing_webhook_events
      ? structuredClone(options.db.billing_webhook_events)
      : [],
  };

  const tokens: Record<string, MockAuthTokenEntry> = {
    ...(options?.tokens ?? {}),
  };

  const makeClient = (): SupabaseClient =>
    ({
      from: (table: keyof InMemoryDb) => new InMemoryQueryBuilder(db, table),
      auth: {
        getUser: async (jwt: string) => {
          const entry = tokens[jwt];
          if (!entry) {
            return {
              data: { user: null },
              error: { message: "Invalid JWT" },
            };
          }
          return {
            data: {
              user: {
                id: entry.id,
                email: entry.email,
                user_metadata: entry.user_metadata ?? {},
              },
            },
            error: null,
          };
        },
        signUp: async ({ email, options: signUpOpts }: { email: string; password: string; options?: { data?: Record<string, unknown> } }) => ({
          data: {
            user: {
              id: crypto.randomUUID(),
              email,
              user_metadata: signUpOpts?.data ?? {},
            },
            session: {
              access_token: "mock-signup-token",
              refresh_token: "mock-refresh-token",
            },
          },
          error: null,
        }),
        signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
          if (password === "wrong-password") {
            return {
              data: { user: null, session: null },
              error: { message: "Invalid login credentials" },
            };
          }
          return {
            data: {
              user: { id: crypto.randomUUID(), email },
              session: {
                access_token: "mock-login-token",
                refresh_token: "mock-refresh-token",
              },
            },
            error: null,
          };
        },
        refreshSession: async ({ refresh_token }: { refresh_token: string }) => {
          if (refresh_token !== "valid-refresh") {
            return {
              data: { user: null, session: null },
              error: { message: "Invalid refresh token" },
            };
          }
          return {
            data: {
              user: { id: crypto.randomUUID(), email: "maya@example.com" },
              session: {
                access_token: "new-access-token",
                refresh_token: "new-refresh-token",
              },
            },
            error: null,
          };
        },
        signOut: async () => ({ error: null }),
        admin: {
          signOut: async (jwt: string) => {
            delete tokens[jwt];
            return { data: null, error: null };
          },
        },
      },
    }) as unknown as SupabaseClient;

  const anon = makeClient();
  const admin = makeClient();

  return {
    db,
    tokens,
    clients: {
      anon,
      admin,
      forUser: () => makeClient(),
    },
  };
}
