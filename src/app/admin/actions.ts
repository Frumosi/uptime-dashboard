"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { isLoggedIn } from "@/plugins/auth";
import { db } from "@/plugins/database";
import { runChecksNow } from "@/lib/monitoring/alerts";
import { validateMonitorUrl } from "@/lib/monitoring/url";

export type FormState = { error?: string; success?: string; values?: { name: string; url: string } };

const MAX_MONITORS = 20; // keeps each run well inside the free function time limit

const schema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(60, "Keep the name under 60 characters."),
  url: z.string().trim().min(1, "Enter an address.").max(500),
});

export async function addMonitor(_prev: FormState, formData: FormData): Promise<FormState> {
  // Send the typed values back on errors, because React clears the form after each submit.
  const values = { name: String(formData.get("name") ?? ""), url: String(formData.get("url") ?? "") };
  if (!(await isLoggedIn())) return { error: "Your session expired. Please log in again.", values };
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const url = validateMonitorUrl(parsed.data.url);
  if (!url.ok) return { error: url.reason, values };
  const existing = await db.monitors.list();
  if (existing.length >= MAX_MONITORS) return { error: `You can monitor up to ${MAX_MONITORS} websites.`, values };
  if (existing.some((m) => m.url === url.url)) return { error: "That address is already being monitored.", values };
  await db.monitors.create({ name: parsed.data.name, url: url.url });
  refresh();
  return { success: `Added ${parsed.data.name}. It will be checked in the next run, or click "Run checks now".` };
}

export async function deleteMonitor(formData: FormData) {
  if (!(await isLoggedIn())) return;
  await db.monitors.remove(String(formData.get("id") ?? ""));
  refresh();
}

export async function runChecks(): Promise<FormState> {
  if (!(await isLoggedIn())) return { error: "Your session expired. Please log in again." };
  const s = await runChecksNow();
  refresh();
  if (s.checked === 0) return { error: "Add a website first." };
  return { success: `Checked ${s.checked} site${s.checked === 1 ? "" : "s"}: ${s.up} up, ${s.down} down (${s.durationMs} ms).` };
}
