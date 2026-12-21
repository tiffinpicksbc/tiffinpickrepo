import { randomUUID } from "node:crypto";
import pg from "pg";

// Local Supabase only. Never point this at a hosted project.
const DB_URL = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export async function connect() {
  const client = new pg.Client({ connectionString: DB_URL });
  await client.connect();
  return client;
}

/** Creates an auth user (the trigger adds a profile) and optionally sets its role. */
export async function createUser(db: pg.Client, role?: "customer" | "vendor" | "admin") {
  const id = randomUUID();
  await db.query(
    `insert into auth.users (id, aud, role, email, instance_id)
     values ($1, 'authenticated', 'authenticated', $2, '00000000-0000-0000-0000-000000000000')`,
    [id, `${id}@test.invalid`],
  );
  if (role) await db.query("update public.profiles set role = $1 where id = $2", [role, id]);
  return id;
}

/** Switches the current transaction to act as anon, or as an authenticated user. */
export async function actAs(db: pg.Client, who: "anon" | { userId: string }) {
  if (who === "anon") {
    await db.query("select set_config('request.jwt.claims', '{\"role\":\"anon\"}', true)");
    await db.query("set local role anon");
  } else {
    const claims = JSON.stringify({ sub: who.userId, role: "authenticated" });
    await db.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await db.query("set local role authenticated");
  }
}

/** Inserts sample waitlist rows as the superuser (as the server would with the service role). */
export async function seedWaitlist(db: pg.Client) {
  // Start from empty tables (inside the test's transaction, so sample seed data returns on rollback).
  await db.query("delete from public.waitlist_students");
  await db.query("delete from public.waitlist_vendors");
  await db.query(
    `insert into public.waitlist_students (email, postal_prefix, campus, diet, cuisines)
     values ('s1@test.invalid', 'V3W', 'sfu_surrey', 'veg', '{punjabi,jain}'),
            ('s2@test.invalid', 'V3W', null, 'halal', '{south_indian}')`,
  );
  await db.query(
    `insert into public.waitlist_vendors (business_name, contact_name, email, phone, permit_status, already_delivers)
     values ('Sample Kitchen', 'Test', 'v1@test.invalid', '+16045550100', 'yes', true)`,
  );
}

/** Runs a query and returns the Postgres error code, or null if it succeeded. */
export async function errorCode(db: pg.Client, sql: string, params: unknown[] = []) {
  await db.query("savepoint attempt");
  try {
    await db.query(sql, params);
    await db.query("release savepoint attempt");
    return null;
  } catch (e) {
    await db.query("rollback to savepoint attempt");
    return (e as { code?: string }).code ?? "unknown";
  }
}

export const INSUFFICIENT_PRIVILEGE = "42501";
