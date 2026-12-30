import { describe, expect, it } from "vitest";
import { formatDay, quietMonths } from "./dates";

describe("dates", () => {
  it("formats a day without shifting it to another time zone", () => {
    expect(formatDay("2026-12-01")).toBe("1 Dec 2026");
    expect(formatDay("2026-09-21")).toBe("21 Sep 2026");
  });

  it.each([
    ["2026-11-30", "2026-11-01", []],
    ["2026-11-01", "2026-10-31", []],
    ["2026-11-09", "2026-09-21", ["October"]],
    ["2026-02-01", "2025-10-31", ["January", "December 2025", "November"]],
  ])("names the months between %s and %s", (newer, older, months) => {
    expect(quietMonths(newer, older)).toEqual(months);
  });
});
