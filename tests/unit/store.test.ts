import { describe, expect, it } from "vitest";
import { memoryStore } from "@/plugins/database";

const UP = { ok: true, statusCode: 200, responseMs: 100, error: null };

describe("memory store", () => {
  it("returns checks in time order and the latest per monitor", async () => {
    const s = memoryStore();
    const m = await s.monitors.create({ name: "A", url: "https://a.example/" });
    await s.checks.add(m.id, { ...UP, responseMs: 2 }, new Date("2026-11-29T10:05:00Z"));
    await s.checks.add(m.id, { ...UP, responseMs: 1 }, new Date("2026-11-29T10:00:00Z"));
    expect((await s.checks.since(m.id, new Date(0))).map((c) => c.responseMs)).toEqual([1, 2]);
    expect((await s.checks.latest()).get(m.id)?.responseMs).toBe(2);
  });

  it("prunes old checks", async () => {
    const s = memoryStore();
    const m = await s.monitors.create({ name: "A", url: "https://a.example/" });
    await s.checks.add(m.id, UP, new Date("2026-01-01T00:00:00Z"));
    await s.checks.add(m.id, UP, new Date("2026-11-29T00:00:00Z"));
    expect(await s.checks.prune(new Date("2026-06-01T00:00:00Z"))).toBe(1);
  });

  it("deletes a monitor's history with it", async () => {
    const s = memoryStore();
    const m = await s.monitors.create({ name: "A", url: "https://a.example/" });
    await s.checks.add(m.id, UP);
    await s.incidents.open(m.id, "x");
    expect(await s.monitors.remove(m.id)).toBe(true);
    expect((await s.checks.latest()).size).toBe(0);
    expect(await s.incidents.list()).toEqual([]);
    expect(await s.monitors.remove(m.id)).toBe(false);
  });
});
