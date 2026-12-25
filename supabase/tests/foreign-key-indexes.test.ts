import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "./helpers";

// Every foreign key in public has an index that starts with its columns, so row-level security, joins and
// cascading deletes stay fast as tables grow. Columns kept only for the record (who did it) are allowed without.

const RECORD_ONLY = new Set([
  "audit_log (actor_id)",
  "community_searches (searched_by)",
  "issues (resolved_by)",
  "kitchen_contracts (created_by)",
  "kitchen_rule_book_shares (shared_by)",
  "kitchen_rule_books (created_by)",
  "kitchen_contracts (sent_by)",
  "kitchen_contracts (signed_by)",
  "payouts (decided_by)",
  "prospect_emails (sent_by)",
  "prospect_searches (searched_by)",
  "platform_settings (updated_by)",
  "reconciliation_findings (order_id)",
  "reconciliation_findings (resolved_by)",
  "service_cities (updated_by)",
  "vendor_documents (reviewed_by)",
  "vendors (permit_checked_by)",
  "vendors (reviewed_by)",
]);

let db: pg.Client;
beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await db.end();
});

describe("foreign keys", () => {
  it("all have an index, except columns kept only for the record", async () => {
    const { rows } = await db.query(`
      select c.conrelid::regclass::text || ' (' || string_agg(a.attname, ',' order by k.n) || ')' as fk
      from pg_constraint c
      join pg_namespace ns on ns.oid = c.connamespace and ns.nspname = 'public'
      join lateral unnest(c.conkey) with ordinality k(attnum, n) on true
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
      where c.contype = 'f'
        and not exists (
          select 1 from pg_index i
          where i.indrelid = c.conrelid
            and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
        )
      group by c.oid, c.conrelid
      order by 1`);
    expect(rows.map((r) => r.fk).filter((fk) => !RECORD_ONLY.has(fk))).toEqual([]);
  });
});
