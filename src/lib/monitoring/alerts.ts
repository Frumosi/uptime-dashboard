/** Sends down/recovered alerts by email through the email plugin (Resend). */
import { sendEmail } from "@/plugins/email";
import { siteConfig } from "@/site.config";
import { alertEmail, runAllChecks, type AlertEvent } from "./run";
import { db } from "@/plugins/database";

export async function emailAlert(event: AlertEvent) {
  if (!siteConfig.alertEmail) {
    console.info(`[uptime] ${event.kind.toUpperCase()}: ${event.monitor.name} (set ALERT_EMAIL to get emails)`);
    return;
  }
  const { subject, text } = alertEmail(event, siteConfig.url);
  return sendEmail({ to: siteConfig.alertEmail, subject, text });
}

/** Runs every check with the real database and email alerts. */
export function runChecksNow() {
  return runAllChecks({ store: db, notify: emailAlert });
}
