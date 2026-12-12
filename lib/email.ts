import "server-only";
import { Resend } from "resend";
import { env, hasKey } from "@/lib/env";
import { APP_NAME, splitAppName } from "@/lib/app";

const resend = hasKey(env.resendApiKey) ? new Resend(env.resendApiKey) : null;
const { first: brandFirst, rest: brandRest } = splitAppName(APP_NAME);

type SendArgs = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

async function send({ to, subject, html, text }: SendArgs) {
  if (!resend) {
    // Development fallback: no RESEND_API_KEY configured.
    console.info(
      `\n[email:dev] RESEND_API_KEY not configured.\n  to: ${to}\n  subject: ${subject}\n  ${text ?? html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}\n`,
    );
    return;
  }

  const { error } = await resend.emails.send({
    from: env.emailFrom,
    to,
    subject,
    html,
    text,
  });

  if (error) {
    console.error("[email] failed to send", error);
    throw new Error(`Failed to send email: ${error.message}`);
  }
}

const shell = (title: string, body: string, cta?: { label: string; url: string }) => `
<!doctype html>
<html>
  <body style="margin:0;background:#0b0b0f;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#e6e6ef;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px;">
      <tr><td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#14141c;border:1px solid #26263a;border-radius:16px;padding:32px;">
          <tr><td>
            <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;margin-bottom:24px;">
              <span style="background:linear-gradient(90deg,#8b5cf6,#ec4899);-webkit-background-clip:text;background-clip:text;color:transparent;">${brandFirst}</span>${brandRest ? ` ${brandRest}` : ""}
            </div>
            <h1 style="font-size:22px;margin:0 0 12px;">${title}</h1>
            <div style="font-size:15px;line-height:1.6;color:#b9b9c9;">${body}</div>
            ${
              cta
                ? `<div style="margin-top:28px;"><a href="${cta.url}" style="display:inline-block;background:linear-gradient(90deg,#8b5cf6,#ec4899);color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px;">${cta.label}</a></div>
                   <p style="margin-top:18px;font-size:12px;color:#6b6b80;word-break:break-all;">${cta.url}</p>`
                : ""
            }
            <p style="margin-top:28px;font-size:12px;color:#6b6b80;">If you didn't request this, you can safely ignore this email.</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

export async function sendVerificationEmail(to: string, url: string) {
  await send({
    to,
    subject: `Verify your email — ${APP_NAME}`,
    html: shell(
      "Verify your email",
      `Welcome to ${APP_NAME}! Confirm your email address to activate your account and unlock your starter credits.`,
      { label: "Verify email", url },
    ),
    text: `Verify your email: ${url}`,
  });
}

/**
 * Send a 6-digit verification code used during registration.
 * The code is displayed prominently and also included in the plain-text part
 * so it works in clients that strip HTML.
 */
export async function sendVerificationCodeEmail(to: string, code: string) {
  const digits = code
    .split("")
    .map(
      (digit) =>
        `<span style="display:inline-block;width:40px;height:52px;line-height:52px;margin:0 4px;text-align:center;font-size:26px;font-weight:700;letter-spacing:0;color:#ffffff;background:#1f1f2e;border:1px solid #34344a;border-radius:10px;">${digit}</span>`,
    )
    .join("");

  await send({
    to,
    subject: `Your ${APP_NAME} verification code is ${code}`,
    html: shell(
      "Verify your email",
      `Welcome to ${APP_NAME}! Enter the 6-digit code below to verify your email address. It expires in 10 minutes.
       <div style="margin:24px 0;text-align:center;">${digits}</div>
       If you didn't request this code, you can safely ignore this email.`,
    ),
    text: `Your ${APP_NAME} verification code is ${code}. It expires in 10 minutes.`,
  });
}

export async function sendResetPasswordEmail(to: string, url: string) {
  await send({
    to,
    subject: `Reset your password — ${APP_NAME}`,
    html: shell(
      "Reset your password",
      "We received a request to reset your password. Click the button below to choose a new one. This link expires in one hour.",
      { label: "Reset password", url },
    ),
    text: `Reset your password: ${url}`,
  });
}

export async function sendWelcomeEmail(to: string, name: string) {
  await send({
    to,
    subject: `Welcome to ${APP_NAME}`,
    html: shell(
      `Welcome, ${name || "creator"}!`,
      "Your account is ready. Start generating stunning images and videos, or open an infinite canvas to explore ideas visually.",
      { label: "Open the studio", url: `${env.appUrl}/studio` },
    ),
    text: `Welcome to ${APP_NAME}. Open the studio: ${env.appUrl}/studio`,
  });
}

export async function sendReceiptEmail(
  to: string,
  details: { credits: number; amount: number; currency: string },
) {
  const amount = (details.amount / 100).toFixed(2);
  await send({
    to,
    subject: `Your ${APP_NAME} receipt`,
    html: shell(
      "Payment received",
      `Thanks for your purchase. We added <strong>${details.credits} credits</strong> to your account. Charged: ${details.currency.toUpperCase()} ${amount}.`,
      { label: "View billing", url: `${env.appUrl}/billing` },
    ),
    text: `Payment received. ${details.credits} credits added. Total ${details.currency.toUpperCase()} ${amount}.`,
  });
}
