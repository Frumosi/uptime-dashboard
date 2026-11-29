/**
 * Checker: makes one HTTP request to a site and reports whether it is up.
 *
 * "Up" means the server answered with a 2xx or 3xx status within the timeout.
 * Everything here takes its dependencies as arguments, so it is easy to test.
 */
import type { CheckResult } from "./types";

export const DEFAULT_TIMEOUT_MS = 10_000;
const USER_AGENT = "UptimeDashboard/1.0 (+https://github.com/Frumosi/uptime-dashboard)";

export function isUpStatus(status: number) {
  return status >= 200 && status < 400;
}

type CheckOptions = {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
};

export async function checkUrl(url: string, opts: CheckOptions = {}): Promise<CheckResult> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch, now = () => performance.now() } = opts;
  const started = now();
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/json;q=0.9,*/*;q=0.8" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const responseMs = Math.round(now() - started);
    // We only need the status. Cancel the body so the connection is freed.
    await res.body?.cancel().catch(() => {});
    const ok = isUpStatus(res.status);
    return { ok, statusCode: res.status, responseMs, error: ok ? null : `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, statusCode: null, responseMs: Math.round(now() - started), error: describeError(err, timeoutMs) };
  }
}

/** Turns low-level network errors into short, human-readable causes. */
export function describeError(err: unknown, timeoutMs = DEFAULT_TIMEOUT_MS): string {
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") return `Timed out after ${timeoutMs / 1000}s`;
    const code = (err.cause as { code?: string } | undefined)?.code;
    switch (code) {
      case "ENOTFOUND":
      case "EAI_AGAIN":
        return "DNS lookup failed";
      case "ECONNREFUSED":
        return "Connection refused";
      case "ECONNRESET":
        return "Connection reset";
      case "CERT_HAS_EXPIRED":
        return "TLS certificate expired";
      case "DEPTH_ZERO_SELF_SIGNED_CERT":
      case "SELF_SIGNED_CERT_IN_CHAIN":
      case "UNABLE_TO_VERIFY_LEAF_SIGNATURE":
      case "ERR_TLS_CERT_ALTNAME_INVALID":
        return "TLS certificate invalid";
    }
    return code ? `Network error (${code})` : err.message || "Network error";
  }
  return "Unknown error";
}

/**
 * Checks a URL, and if it fails, waits a moment and tries once more.
 * One retry avoids paging you for a single dropped packet.
 */
export async function checkWithRetry(
  url: string,
  opts: CheckOptions & { retryDelayMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<CheckResult> {
  const { retryDelayMs = 2_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), ...rest } = opts;
  const first = await checkUrl(url, rest);
  if (first.ok) return first;
  await sleep(retryDelayMs);
  return checkUrl(url, rest);
}
