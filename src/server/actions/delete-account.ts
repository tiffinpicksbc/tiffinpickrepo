"use server";

import { redirect } from "next/navigation";
import { logError } from "@/lib/log";
import { requireCustomer } from "@/server/account/auth";
import { sendEmail } from "@/server/email";
import type { FormState } from "@/server/actions/form-state";
import { createServiceClient } from "@/server/supabase/service";

/**
 * "Delete my account" (founder, 2026-12-24). `delete_my_account()` checks the customer may (no running plan, not a
 * kitchen or admin) and wipes their details; then we delete their problem photos and the login, email a goodbye and
 * sign them out. Past orders stay for tax records, without their name, phone or address.
 */
export async function deleteMyAccount(_prev: FormState, form: FormData): Promise<FormState> {
  if (form.get("confirm") !== "on") {
    return { status: "error", errors: { confirm: "Tick the box to confirm." } };
  }
  const { supabase, user } = await requireCustomer("/account/delete");
  const { data: photos, error } = await supabase.rpc("delete_my_account");
  if (error) {
    if (error.hint === "open_orders") {
      return {
        status: "error",
        message: "You have a plan that's still running. Cancel it or let it finish first.",
      };
    }
    if (error.hint === "not_customer") {
      return {
        status: "error",
        message:
          "This account runs a kitchen or the admin. Email hello@tiffinpicks.ca and we'll close it with you.",
      };
    }
    logError("delete_my_account failed", { code: error.code });
    return { status: "error", message: "Something went wrong. Please try again in a few minutes." };
  }

  const db = createServiceClient();
  if (photos?.length) {
    const { error: photoError } = await db.storage.from("issue-photos").remove(photos);
    if (photoError) logError("delete account photos failed", { message: photoError.message });
  }
  const { error: userError } = await db.auth.admin.deleteUser(user.id);
  if (userError) {
    // The details are already gone; pressing again finishes the job.
    logError("delete account user failed", { message: userError.message });
    return {
      status: "error",
      message: "We couldn't finish deleting your account. Please press the button again.",
    };
  }
  if (user.email) {
    await sendEmail({
      to: user.email,
      subject: "Your Tiffin Picks account is deleted",
      idempotencyKey: `account-deleted/${user.id}`,
      text: [
        "Your Tiffin Picks account and your details are deleted, as you asked.",
        "We keep a record of past orders for tax purposes, without your name, phone or address.",
        "You're welcome back any time: signing up again starts a new account.",
        "— Tiffin Picks",
      ].join("\n\n"),
    });
  }
  await supabase.auth.signOut();
  redirect("/account/deleted");
}
