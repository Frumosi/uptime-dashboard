/**
 * Email plugin: sends emails through Resend (resend.com, free tier).
 *
 * Set in .env:
 *   RESEND_API_KEY=re_xxx
 *   EMAIL_FROM="My Website <hello@yourdomain.com>"   (a domain you verified in Resend)
 *
 * Without RESEND_API_KEY, emails are printed to the server log instead,
 * so the site still works while you build it.
 */
import { siteConfig } from "@/site.config";

type Email = { to: string; subject: string; text: string; replyTo?: string };

export async function sendEmail({ to, subject, text, replyTo }: Email) {
  if (!siteConfig.plugins.email) return { sent: false, reason: "disabled" as const };
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email plugin] (not sent, no RESEND_API_KEY)\nTo: ${to}\nSubject: ${subject}\n\n${text}`);
    return { sent: false, reason: "not-configured" as const };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? `${siteConfig.name} <onboarding@resend.dev>`,
      to: [to],
      subject,
      text,
      ...(replyTo && { reply_to: replyTo }),
    }),
  });
  if (!res.ok) {
    console.error("[email plugin] Resend error", res.status, await res.text());
    return { sent: false, reason: "error" as const };
  }
  return { sent: true as const };
}
