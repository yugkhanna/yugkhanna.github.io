import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import { TextWithLinks } from "./TextWithLinks";

it("turns only safe Markdown links into links", () => {
  const { container } = render(
    <TextWithLinks text="I built [a thing](https://example.com/a), so [say hi](/consulting). [Not](javascript:x) this." />,
    { wrapper: MemoryRouter },
  );
  expect(container).toHaveTextContent(
    "I built a thing, so say hi. [Not](javascript:x) this.",
  );
  expect(
    screen.getAllByRole("link").map((link) => link.getAttribute("href")),
  ).toEqual(["https://example.com/a", "/consulting"]);
});
