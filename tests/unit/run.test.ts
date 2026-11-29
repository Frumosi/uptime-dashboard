import { describe, expect, it, vi } from "vitest";
import { memoryStore } from "@/plugins/database";
import { alertEmail, runAllChecks, type AlertEvent } from "@/lib/monitoring/run";
import type { CheckResult } from "@/lib/monitoring/types";

const UP: CheckResult = { ok: true, statusCode: 200, responseMs: 120, error: null };
const DOWN: CheckResult = { ok: false, statusCode: 503, responseMs: 80, error: "HTTP 503" };

async function setup() {
  const store = memoryStore();
  const site = await store.monitors.create({ name: "Site", url: "https://example.com/" });
  const events: AlertEvent[] = [];
  const notify = vi.fn(async (e: AlertEvent) => void events.push(e));
  let clock = new Date("2026-11-29T10:00:00Z").getTime();
  const now = () => new Date(clock);
  const tick = (min: number) => (clock += min * 60_000);
  return { store, site, events, notify, now, tick };
}

describe("runAllChecks", () => {
  it("records a check for every monitor", async () => {
    const { store, site, notify, now } = await setup();
    await store.monitors.create({ name: "Other", url: "https://example.org/" });
    const s = await runAllChecks({ store, check: async () => UP, notify, now });
    expect(s).toMatchObject({ checked: 2, up: 2, down: 0, alerts: [] });
    expect((await store.checks.latest()).get(site.id)).toMatchObject({ ok: true, responseMs: 120 });
    expect(notify).not.toHaveBeenCalled();
  });

  it("opens one incident and sends one alert when a site goes down", async () => {
    const { store, site, events, notify, now, tick } = await setup();
    await runAllChecks({ store, check: async () => DOWN, notify, now });
    tick(5);
    await runAllChecks({ store, check: async () => DOWN, notify, now }); // still down: no second email
    expect(events.map((e) => e.kind)).toEqual(["down"]);
    const open = await store.incidents.openFor(site.id);
    expect(open).toMatchObject({ cause: "HTTP 503", resolvedAt: null });
  });

  it("resolves the incident and reports downtime when it recovers", async () => {
    const { store, site, events, notify, now, tick } = await setup();
    await runAllChecks({ store, check: async () => DOWN, notify, now });
    tick(15);
    const s = await runAllChecks({ store, check: async () => UP, notify, now });
    expect(s.alerts).toEqual([{ monitor: "Site", kind: "recovered" }]);
    const recovered = events[1];
    expect(recovered.kind === "recovered" && recovered.downtimeMs).toBe(15 * 60_000);
    expect(await store.incidents.openFor(site.id)).toBeNull();
    expect((await store.incidents.list())[0].resolvedAt).toBe("2026-11-29T10:15:00.000Z");
  });

  it("keeps going when sending an alert fails", async () => {
    const { store, notify, now } = await setup();
    notify.mockRejectedValueOnce(new Error("Resend is down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const s = await runAllChecks({ store, check: async () => DOWN, notify, now });
    expect(s.down).toBe(1);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("alertEmail", () => {
  it("writes clear down and recovery emails", async () => {
    const { site } = await setup();
    const incident = { id: "i", monitorId: site.id, cause: "HTTP 503", startedAt: "2026-11-29T10:00:00Z", resolvedAt: null };
    const down = alertEmail({ kind: "down", monitor: site, result: DOWN, incident }, "https://status.example");
    expect(down.subject).toBe("🔴 DOWN: Site");
    expect(down.text).toContain("Cause:   HTTP 503");
    expect(down.text).toContain(`https://status.example/monitors/${site.id}`);

    const up = alertEmail({ kind: "recovered", monitor: site, result: UP, incident, downtimeMs: 754_000 }, "https://status.example");
    expect(up.subject).toBe("✅ RECOVERED: Site (down 12m)");
  });
});
