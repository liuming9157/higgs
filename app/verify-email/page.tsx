"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, MailCheck } from "lucide-react";
import { authClient, useSession } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n/provider";
import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyCodeForm } from "@/components/auth/verify-code-form";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#08080c]">
          <Spinner className="h-6 w-6 text-violet-400" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}

function VerifyEmailContent() {
  const { dict } = useI18n();
  const { data: session } = useSession();
  const searchParams = useSearchParams();

  const [draft, setDraft] = useState("");
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const queryEmail = searchParams.get("email") ?? "";
  const failed = Boolean(searchParams.get("error"));
  // Sign-in no longer emails a code, so arriving from login means the user must
  // request one explicitly.
  const fromLogin = searchParams.get("from") === "login";
  const email = queryEmail || submittedEmail || session?.user?.email || "";
  const alreadyVerified = Boolean(session?.user?.emailVerified);

  async function onStart(event: FormEvent) {
    event.preventDefault();
    const value = draft.trim();
    if (!value) return;
    setError(null);
    setLoading(true);
    try {
      // Enumeration-safe: unknown addresses return success without sending.
      await authClient.emailOtp.sendVerificationOtp({
        email: value,
        type: "email-verification",
      });
      setSubmittedEmail(value);
    } catch {
      setError(dict.errors.generic);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={dict.auth.verifyTitle}
      subtitle={fromLogin ? dict.auth.emailNotVerified : dict.auth.verifySubtitle}
      footer={
        <Link href="/dashboard" className="font-medium text-violet-300 hover:text-violet-200">
          {dict.nav.dashboard}
        </Link>
      }
    >
      {alreadyVerified ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-3 text-sm text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            {dict.auth.emailVerifiedNow}
          </div>
          <Link href="/dashboard">
            <Button className="w-full">{dict.nav.dashboard}</Button>
          </Link>
        </div>
      ) : failed ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-3 text-sm text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {dict.auth.verifyFailed}
        </div>
      ) : email ? (
        <VerifyCodeForm email={email} codeSent={!fromLogin} />
      ) : (
        <form onSubmit={onStart} className="space-y-4">
          <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3 text-xs text-zinc-300">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
            {dict.auth.verifySubtitle}
          </div>
          <div>
            <Label htmlFor="verify-email-input">{dict.common.email}</Label>
            <Input
              id="verify-email-input"
              type="email"
              autoComplete="email"
              required
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="you@example.com"
            />
          </div>
          {error && <p className="text-xs text-red-300">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Spinner /> : null}
            {dict.auth.sendCode}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
