import "server-only";
import { toCsv } from "@/lib/admin/csv";
import { adminOrNull } from "@/server/admin/auth";

const PAGE = 1000;

/** Streams every non-deleted row of a waitlist table as CSV, for admins only. */
export async function exportCsv(table: "waitlist_students" | "waitlist_vendors", columns: readonly string[]) {
  const admin = await adminOrNull();
  if (!admin) return new Response("Not found", { status: 404 });
  const { supabase, user } = admin;

  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select(columns.join(","))
      .is("deleted_at", null)
      // id breaks ties: rows created together share a timestamp, and paging needs one fixed order so no row is
      // skipped or repeated at a page boundary.
      .order("created_at")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) return new Response("Export failed", { status: 500 });
    rows.push(...(data as unknown as Record<string, unknown>[]));
    if (data.length < PAGE) break;
  }

  const { error: auditError } = await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "export_csv",
    target_table: table,
    metadata: { rows: rows.length },
  });
  if (auditError) return new Response("Export failed", { status: 500 });

  const date = new Date().toISOString().slice(0, 10);
  return new Response(toCsv(columns, rows as Parameters<typeof toCsv>[1]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${table}-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
