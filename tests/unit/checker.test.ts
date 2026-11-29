import { describe, expect, it, vi } from "vitest";
import { checkUrl, checkWithRetry, describeError, isUpStatus } from "@/lib/monitoring/checker";

function fakeClock(...times: number[]) {
  let i = 0;
  return () => times[Math.min(i++, times.length - 1)];
}

describe("isUpStatus", () => {
  it.each([
    [200, true],
    [204, true],
    [301, true],
    [399, true],
    [400, false],
    [404, false],
    [500, false],
    [503, false],
  ])("HTTP %i -> %s", (status, up) => expect(isUpStatus(status)).toBe(up));
});

describe("checkUrl", () => {
  it("reports a healthy site with its response time", async () => {
    const fetchImpl = vi.fn(async () => new Response("ok", { status: 200 }));
    const r = await checkUrl("https://example.com", { fetchImpl, now: fakeClock(1000, 1123.4) });
    expect(r).toEqual({ ok: true, statusCode: 200, responseMs: 123, error: null });
    expect(fetchImpl).toHaveBeenCalledWith("https://example.com", expect.objectContaining({ method: "GET", redirect: "follow" }));
  });

  it("treats a 5xx as down and explains why", async () => {
    const fetchImpl = vi.fn(async () => new Response("", { status: 503 }));
    const r = await checkUrl("https://example.com", { fetchImpl, now: fakeClock(0, 50) });
    expect(r).toMatchObject({ ok: false, statusCode: 503, error: "HTTP 503" });
  });

  it("turns network failures into readable errors", async () => {
    const err = Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });
    const fetchImpl = vi.fn(async () => Promise.reject(err));
    const r = await checkUrl("https://nope.invalid", { fetchImpl, now: fakeClock(0, 5) });
    expect(r).toEqual({ ok: false, statusCode: null, responseMs: 5, error: "DNS lookup failed" });
  });

  it("times out slow sites", async () => {
    const fetchImpl: typeof fetch = (_url, init) =>
      new Promise((_, reject) => init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason)));
    const r = await checkUrl("https://slow.example", { fetchImpl, timeoutMs: 20 });
    expect(r.ok).toBe(false);
    expect(r.error).toBe("Timed out after 0.02s");
  });
});

describe("describeError", () => {
  it("maps known error codes", () => {
    const mk = (code: string) => Object.assign(new Error("x"), { cause: { code } });
    expect(describeError(mk("ECONNREFUSED"))).toBe("Connection refused");
    expect(describeError(mk("CERT_HAS_EXPIRED"))).toBe("TLS certificate expired");
    expect(describeError(mk("ERR_TLS_CERT_ALTNAME_INVALID"))).toBe("TLS certificate invalid");
    expect(describeError(mk("EWHATEVER"))).toBe("Network error (EWHATEVER)");
    expect(describeError("weird")).toBe("Unknown error");
  });
});

describe("checkWithRetry", () => {
  it("does not retry when the first check passes", async () => {
    const fetchImpl = vi.fn(async () => new Response("", { status: 200 }));
    const sleep = vi.fn(async () => {});
    await checkWithRetry("https://example.com", { fetchImpl, sleep });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("retries once so a single blip is not reported as an outage", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("", { status: 502 }))
      .mockResolvedValueOnce(new Response("", { status: 200 }));
    const sleep = vi.fn(async () => {});
    const r = await checkWithRetry("https://example.com", { fetchImpl, sleep, retryDelayMs: 1 });
    expect(r.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(1);
  });
});
