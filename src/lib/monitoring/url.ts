/**
 * Validates URLs people add as monitors.
 *
 * Only public http(s) addresses are allowed. Blocking localhost and private
 * network ranges stops the checker being used to probe the server's own
 * internal network (an attack called SSRF).
 */
import { isIP } from "node:net";

const BLOCKED_HOSTNAMES = new Set(["localhost", "metadata.google.internal"]);

export function isPrivateIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local, cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224 // multicast and reserved
    );
  }
  if (v === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    if (lower.startsWith("::ffff:")) return isPrivateIp(lower.slice(7));
    return /^(fc|fd|fe8|fe9|fea|feb)/.test(lower);
  }
  return false;
}

export type UrlCheck = { ok: true; url: string } | { ok: false; reason: string };

export function validateMonitorUrl(input: string): UrlCheck {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return { ok: false, reason: "Enter a full address, like https://example.com" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: "Only http:// and https:// addresses can be monitored." };
  }
  if (url.username || url.password) {
    return { ok: false, reason: "Addresses with a username or password aren't allowed." };
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith(".localhost") || host.endsWith(".internal") || isPrivateIp(host)) {
    return { ok: false, reason: "Private and local network addresses can't be monitored." };
  }
  if (!isIP(host) && !host.includes(".")) {
    return { ok: false, reason: "Enter a public domain name, like example.com" };
  }
  return { ok: true, url: url.toString() };
}
