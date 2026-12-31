import { describe, expect, it } from "vitest";
import { toMailto } from "./messages";

describe("toMailto", () => {
  it("fills in a message that fits", () => {
    expect(toMailto("yug@example.com", " Hi & bye ")).toEqual({
      href: "mailto:yug@example.com?subject=Hello%20from%20your%20website&body=Hi%20%26%20bye",
      fits: true,
    });
  });

  it("leaves out one that email apps would cut off", () => {
    expect(toMailto("yug@example.com", "नमस्ते ".repeat(60))).toEqual({
      href: "mailto:yug@example.com?subject=Hello%20from%20your%20website",
      fits: false,
    });
  });
});
