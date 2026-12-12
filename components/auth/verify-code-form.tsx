"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, KeyRound, MailCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n/provider";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

const RESEND_COOLDOWN_SECONDS = 45;

/**
 * Enter the 6-digit code emailed at registration to verify the address.
 * Works both inline (signup step 2) and on the dedicated /verify-email page.
 */
export function VerifyCodeForm({
  email,
  onVerified,
  redirectTo = "/dashboard",
  codeSent = true,
}: {
  email: string;
  onVerified?: () => void;
  redirectTo?: string;
  /** Whether a code was already emailed (false when arriving from sign-in). */
  codeSent?: boolean;
}) {
  const { dict } = useI18n();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [hasSent, setHasSent] = useState(codeSent);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const otp = code.replace(/\D/g, "").slice(0, 6);
    if (otp.length !== 6) {
      setError(dict.auth.enterCode);
      return;
    }
    setError(null);
    setVerifying(true);
    try {
      const result = await authClient.emailOtp.verifyEmail({ email, otp });
      if (result.error) {
        setError(result.error.message ?? dict.auth.invalidCode);
        return;
      }
      setVerified(true);
      if (onVerified) {
        onVerified();
      } else {
        router.push(redirectTo);
        router.refresh();
      }
    } catch {
      setError(dict.errors.generic);
    } finally {
      setVerifying(false);
    }
  }

  async function onResend() {
    if (cooldown > 0 || resending) return;
    setError(null);
    setResending(true);
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });
      if (result.error) {
        setError(result.error.message ?? dict.errors.generic);
        return;
      }
      setResent(true);
      setHasSent(true);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch {
      setError(dict.errors.generic);
    } finally {
      setResending(false);
    }
  }

  if (verified) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-3 text-sm text-emerald-300">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        {dict.auth.verifySuccess}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2 rounded-xl border border-violet-500/20 bg-violet-500/10 px-3 py-3 text-sm text-violet-200">
        <MailCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {hasSent
            ? dict.auth.codeSentTo.replace("{email}", email)
            : dict.auth.codeNotSent}
        </span>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <Label htmlFor="otp-code">{dict.auth.verificationCode}</Label>
          <Input
            id="otp-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            pattern="[0-9]*"
            maxLength={6}
            value={code}
            onChange={(event) =>
              setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            placeholder="000000"
            className="text-center text-2xl font-semibold tracking-[0.6em]"
          />
          <p className="mt-1.5 flex items-center gap-1 text-[11px] text-zinc-500">
            <KeyRound className="h-3 w-3" />
            {dict.auth.codeExpires}
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {error}
          </div>
        )}

        <Button type="submit" className="w-full" disabled={verifying}>
          {verifying ? <Spinner /> : null}
          {verifying ? dict.auth.verifying : dict.auth.verifyAction}
        </Button>
      </form>

      <div className="flex flex-col items-center gap-1.5 text-center text-xs text-zinc-500">
        {resent && <span className="text-emerald-300">{dict.auth.codeResent}</span>}
        <button
          type="button"
          onClick={onResend}
          disabled={cooldown > 0 || resending}
          className="font-medium text-violet-300 transition hover:text-violet-200 disabled:cursor-not-allowed disabled:text-zinc-600"
        >
          {resending
            ? dict.auth.sendingCode
            : cooldown > 0
              ? dict.auth.resendIn.replace("{s}", String(cooldown))
              : hasSent
                ? dict.auth.resendCode
                : dict.auth.sendCode}
        </button>
      </div>
    </div>
  );
}
