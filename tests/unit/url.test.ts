import { describe, expect, it } from "vitest";
import { isPrivateIp, validateMonitorUrl } from "@/lib/monitoring/url";

describe("validateMonitorUrl", () => {
  it.each(["https://example.com", "http://example.com/health?x=1", "https://8.8.8.8/"])("accepts %s", (u) => {
    expect(validateMonitorUrl(u).ok).toBe(true);
  });

  it("normalises the address", () => {
    expect(validateMonitorUrl("  https://Example.com  ")).toEqual({ ok: true, url: "https://example.com/" });
  });

  it.each([
    ["not a url", "Enter a full address"],
    ["ftp://example.com", "Only http"],
    ["javascript:alert(1)", "Only http"],
    ["https://user:pass@example.com", "username or password"],
    ["http://localhost:3000", "Private"],
    ["http://app.localhost", "Private"],
    ["http://127.0.0.1", "Private"],
    ["http://10.0.0.5", "Private"],
    ["http://192.168.1.1", "Private"],
    ["http://172.20.0.1", "Private"],
    ["http://169.254.169.254/latest/meta-data", "Private"], // cloud metadata endpoint
    ["http://[::1]/", "Private"],
    ["http://intranet", "public domain"],
  ])("rejects %s", (u, reason) => {
    const r = validateMonitorUrl(u);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain(reason);
  });
});

describe("isPrivateIp", () => {
  it("knows public from private", () => {
    expect(isPrivateIp("1.1.1.1")).toBe(false);
    expect(isPrivateIp("172.32.0.1")).toBe(false);
    expect(isPrivateIp("100.64.0.1")).toBe(true);
    expect(isPrivateIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateIp("fd00::1")).toBe(true);
    expect(isPrivateIp("2606:4700::1111")).toBe(false);
    expect(isPrivateIp("example.com")).toBe(false);
  });
});
