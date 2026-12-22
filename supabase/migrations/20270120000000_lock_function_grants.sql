-- Security hardening: functions are callable by PUBLIC unless revoked. These are only used inside triggers or
-- other security-definer functions, so nobody needs to call them through the API. A database test
-- (supabase/tests/function-grants.test.ts) now lists every function anon and signed-in users may call.

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_vendor_slug() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.cancel_refund_cents(public.orders) from public, anon, authenticated;
revoke execute on function public.meal_changeable(public.deliveries) from public, anon, authenticated;
