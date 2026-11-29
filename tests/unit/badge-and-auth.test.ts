import { describe, expect, it } from "vitest";
import { badgeColor, renderBadge } from "@/lib/monitoring/badge";
import { isAuthorizedCron } from "@/lib/monitoring/cron-auth";

describe("badge", () => {
  it("renders an accessible SVG", () => {
    const svg = renderBadge("uptime", "99.98%", badgeColor(99.98));
    expect(svg).toContain('aria-label="uptime: 99.98%"');
    expect(svg).toContain("#0aac23");
  });
  it("escapes text so it can't inject markup", () => {
    expect(renderBadge("<script>", "a&b", "#000")).not.toContain("<script>");
  });
  it("colours by uptime", () => {
    expect(badgeColor(null)).toBe("#9f9f9f");
    expect(badgeColor(99.5)).toBe("#97ca00");
    expect(badgeColor(90)).toBe("#dc3c3d");
  });
});

describe("isAuthorizedCron", () => {
  it("requires the exact bearer secret", () => {
    expect(isAuthorizedCron("Bearer s3cret-value", "s3cret-value", true)).toBe(true);
    expect(isAuthorizedCron("Bearer wrong", "s3cret-value", true)).toBe(false);
    expect(isAuthorizedCron("s3cret-value", "s3cret-value", true)).toBe(false);
    expect(isAuthorizedCron(null, "s3cret-value", true)).toBe(false);
  });
  it("refuses everything in production when no secret is configured", () => {
    expect(isAuthorizedCron("Bearer anything", undefined, true)).toBe(false);
    expect(isAuthorizedCron(null, undefined, false)).toBe(true);
  });
});

describe("isAuthorizedCron whitespace", () => {
  it("ignores a stray newline around a pasted secret", () => {
    expect(isAuthorizedCron("Bearer abc123", "abc123\n", true)).toBe(true);
    expect(isAuthorizedCron("Bearer abc123 ", "abc123", true)).toBe(true);
    expect(isAuthorizedCron("Bearer   ", "  ", true)).toBe(false);
  });
});
