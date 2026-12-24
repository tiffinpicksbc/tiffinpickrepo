"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COMMUNITY_KINDS, COMMUNITY_STATUSES } from "@/lib/communities/discover";
import { CAMPUSES } from "@/lib/constants/campuses";
import { logError } from "@/lib/log";
import { formDataToObject } from "@/lib/validation/waitlist";
import { adminOrNull } from "@/server/admin/auth";
import type { FormState } from "@/server/actions/form-state";
import { isServiceCity } from "@/server/cities";
import { findMoreCommunities } from "@/server/communities/find-more";

const SIGNED_OUT: FormState = { status: "error", message: "Your session has ended. Please sign in again." };
const values = <T extends readonly { value: string }[]>(list: T) =>
  list.map((x) => x.value) as [T[number]["value"], ...T[number]["value"][]];

const linkSchema = z.object({
  link: z.url({ protocol: /^https?$/ }).max(500),
  name: z.string().trim().min(1).max(120),
  kind: z.enum(values(COMMUNITY_KINDS)),
  city: z.string().max(40).default(""),
  campus: z.union([z.literal(""), z.enum(values(CAMPUSES))]).default(""),
});

/** Adds a group from a link the admin found in their own browser (free). */
export async function addCommunity(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form) as Record<string, string>;
  const parsed = linkSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      errors[field] ??=
        field === "link"
          ? "Paste the full link, starting with https://"
          : field === "name"
            ? "Give the group's name."
            : "Choose one.";
    }
    return { status: "error", errors, values: raw };
  }
  const d = parsed.data;
  const admin = await adminOrNull();
  if (!admin) return { ...SIGNED_OUT, values: raw };
  if (d.city && !(await isServiceCity(d.city)))
    return { status: "error", errors: { city: "Choose the city." }, values: raw };
  const campus = CAMPUSES.find((c) => c.value === d.campus);
  const { data, error } = await admin.supabase.rpc("add_community", {
    p_name: d.name,
    p_kind: d.kind,
    p_link: d.link,
    p_city: d.city || campus?.city || undefined,
    p_campus: campus?.label,
  });
  if (error) {
    logError("add_community failed", { code: error.code });
    return { status: "error", message: "That didn't save. Please try again.", values: raw };
  }
  if (!data) return { status: "error", errors: { link: "That link is already on the list." }, values: raw };
  revalidatePath("/admin/communities");
  return { status: "success", message: `Added ${d.name}.` };
}

export async function findCommunities(): Promise<FormState> {
  const admin = await adminOrNull();
  if (!admin) return SIGNED_OUT;
  const result = await findMoreCommunities(admin.supabase);
  revalidatePath("/admin/communities");
  if (!result.ok) {
    return {
      status: "error",
      message:
        result.reason === "not_configured"
          ? "Searching isn't set up yet: add the BRAVE_SEARCH_API_KEY secret in Cloudflare, or use the free search links and Add a group."
          : result.reason === "monthly_limit"
            ? "That's this month's free searches used up. Use the free search links until next month."
            : "The search didn't answer. Please try again in a minute.",
    };
  }
  return {
    status: "success",
    message: `Searched ${result.places.join(", ")}: ${result.results} results, ${result.added} groups added. Press again for the next campuses.`,
  };
}

const statusSchema = z.object({
  id: z.uuid(),
  status: z.enum(values(COMMUNITY_STATUSES)),
  notes: z.string().max(1000).default(""),
});

export async function setCommunityStatus(form: FormData): Promise<void> {
  const parsed = statusSchema.safeParse(formDataToObject(form));
  if (!parsed.success) return;
  const admin = await adminOrNull();
  if (!admin) return;
  const { error } = await admin.supabase.rpc("set_community_status", {
    p_id: parsed.data.id,
    p_status: parsed.data.status,
    p_notes: parsed.data.notes,
  });
  if (error) logError("set_community_status failed", { code: error.code });
  revalidatePath("/admin/communities");
}
