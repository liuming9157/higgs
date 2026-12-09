"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, MailCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n/provider";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

export default function ForgotPasswordPage() {
  const { dict } = useI18n();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (result.error) {
        setError(result.error.message ?? dict.errors.generic);
        return;
      }
      setSent(true);
    } catch {
      setError(dict.errors.generic);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={dict.auth.resetTitle}
      subtitle={dict.auth.resetSubtitle}
      footer={
        <Link href="/login" className="font-medium text-violet-300 hover:text-violet-200">
          {dict.auth.backToLogin}
        </Link>
      }
    >
      {sent ? (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-3 text-sm text-emerald-300">
          <MailCheck className="mt-0.5 h-4 w-4 shrink-0" />
          {dict.auth.resetSent}
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email">{dict.common.email}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </div>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Spinner /> : null}
            {dict.auth.sendResetLink}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
