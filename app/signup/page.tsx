"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Gift } from "lucide-react";
import { signUp, signIn } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n/provider";
import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyCodeForm } from "@/components/auth/verify-code-form";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

export default function SignupPage() {
  const { dict } = useI18n();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [step, setStep] = useState<"details" | "verify">("details");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      // Creates the (unverified) account and emails a 6-digit code. With
      // requireEmailVerification enabled, no session is issued yet.
      const result = await signUp.email({
        name,
        email,
        password,
        callbackURL: "/dashboard",
      });
      if (result.error) {
        setError(result.error.message ?? dict.errors.generic);
        return;
      }
      setStep("verify");
    } catch {
      setError(dict.errors.generic);
    } finally {
      setLoading(false);
    }
  }

  async function onGoogle() {
    setError(null);
    setGoogleLoading(true);
    try {
      await signIn.social({ provider: "google", callbackURL: "/dashboard" });
    } catch {
      setError(dict.errors.generic);
      setGoogleLoading(false);
    }
  }

  if (step === "verify") {
    return (
      <AuthShell
        title={dict.auth.verifyCodeTitle}
        subtitle={dict.auth.verifyCodeSubtitle}
        footer={
          <button
            type="button"
            onClick={() => {
              setStep("details");
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 font-medium text-violet-300 hover:text-violet-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {dict.auth.changeEmail}
          </button>
        }
      >
        <VerifyCodeForm
          email={email}
          onVerified={() => {
            router.push("/dashboard");
            router.refresh();
          }}
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={dict.auth.signupTitle}
      subtitle={dict.auth.signupSubtitle}
      footer={
        <>
          {dict.auth.hasAccount}{" "}
          <Link href="/login" className="font-medium text-violet-300 hover:text-violet-200">
            {dict.common.signIn}
          </Link>
        </>
      }
    >
      <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
        <Gift className="h-4 w-4 shrink-0" />
        {dict.auth.signupSubtitle}
      </div>

      <Button variant="secondary" className="w-full" onClick={onGoogle} disabled={googleLoading}>
        {googleLoading ? <Spinner /> : <GoogleIcon />}
        {dict.auth.googleButton}
      </Button>

      <div className="my-5 flex items-center gap-3 text-[11px] text-zinc-500">
        <span className="h-px flex-1 bg-white/10" />
        {dict.auth.emailDivider}
        <span className="h-px flex-1 bg-white/10" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <Label htmlFor="name">{dict.common.name}</Label>
          <Input
            id="name"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ada Lovelace"
          />
        </div>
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
        <div>
          <Label htmlFor="password">{dict.common.password}</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
          <p className="mt-1 text-[11px] text-zinc-500">{dict.auth.passwordHint}</p>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {error}
          </div>
        )}

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? <Spinner /> : null}
          {loading ? dict.auth.creatingAccount : dict.auth.createAccount}
        </Button>
      </form>

      <p className="mt-5 text-center text-[11px] leading-relaxed text-zinc-500">
        {dict.auth.agree}
      </p>
    </AuthShell>
  );
}
