import type { Metadata } from "next";
import { SignUp } from "@/components/forms/sign-up";
import { cityOptions } from "@/server/cities";

export const metadata: Metadata = {
  title: "Sign up",
  description:
    "Sign up to Tiffin Picks with your email. No password. See the kitchens that deliver to your city.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function SignUpPage({ searchParams }: { searchParams: SearchParams }) {
  const [{ invited, city }, cities] = await Promise.all([searchParams, cityOptions()]);
  const known = typeof city === "string" && cities.some((c) => c.value === city) ? city : undefined;
  return (
    <div className="mx-auto max-w-md px-4 pt-10 pb-16">
      <div className="space-y-6 rounded-2xl border border-line p-6 shadow-sm sm:p-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Sign up</h1>
          <p className="mt-2 text-muted">
            Enter your email and we&apos;ll send you a code. Then tell us your city and see the kitchens that
            deliver there. As new kitchens join, they show up for you.
          </p>
        </div>
        {invited === "1" && (
          <p role="status" className="rounded-xl bg-brand-soft p-4">
            A friend invited you. Sign up and their invite is counted.
          </p>
        )}
        <SignUp city={known} cities={cities} />
      </div>
    </div>
  );
}
