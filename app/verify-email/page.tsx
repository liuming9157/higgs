"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, MailCheck } from "lucide-react";
import { authClient, useSession } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n/provider";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

export default function VerifyEmailPage() {
  const { dict } = useI18n();
  const { data: session } = useSession();
  const [failed, setFailed] = useState(false);
  const [email, setEmail] = useState("");
  const [resent, setResent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error")) setFailed(true);
    if (session?.user?.email) setEmail(session.user.email);
  }, [session]);

  async function onResend(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: "/verify-email",
      });
      if (result.error) {
        setError(result.error.message ?? dict.errors.generic);
        return;
      }
      setResent(true);
    } catch {
      setError(dict.errors.generic);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={dict.auth.verifyTitle}
      subtitle={dict.auth.verifySubtitle}
      footer={
        <Link href="/dashboard" className="font-medium text-violet-300 hover:text-violet-200">
          {dict.nav.dashboard}
        </Link>
      }
    >
      {failed ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-3 text-sm text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {dict.auth.verifyFailed}
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-3 text-sm text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          {dict.auth.checkInbox}
        </div>
      )}

      <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="mb-2 flex items-center gap-2 text-xs font-medium text-zinc-300">
          <MailCheck className="h-4 w-4 text-violet-300" />
          {dict.auth.verifySubtitle}
        </div>
        {resent ? (
          <p className="text-xs text-emerald-300">{dict.auth.checkInbox}</p>
        ) : (
          <form onSubmit={onResend} className="space-y-3">
            <Label htmlFor="resend-email">{dict.common.email}</Label>
            <Input
              id="resend-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
            {error && (
              <p className="text-xs text-red-300">{error}</p>
            )}
            <Button type="submit" variant="secondary" className="w-full" disabled={loading}>
              {loading ? <Spinner /> : null}
              {dict.auth.sendResetLink}
            </Button>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
