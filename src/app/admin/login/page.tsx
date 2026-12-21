import { Suspense } from "react";
import { LoginForm } from "./login-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AdminLoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto mt-6 max-w-md space-y-6 rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <h1 className="text-3xl font-bold tracking-tight">Admin sign-in</h1>
      <Suspense>
        <LoginError searchParams={searchParams} />
      </Suspense>
      <LoginForm />
    </div>
  );
}

const messages: Record<string, string> = {
  "not-admin": "That account does not have admin access.",
  link: "That sign-in link is invalid or has expired. Please request a new one.",
};

async function LoginError({ searchParams }: { searchParams: SearchParams }) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? messages[error] : undefined;
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
      {message}
    </p>
  );
}
