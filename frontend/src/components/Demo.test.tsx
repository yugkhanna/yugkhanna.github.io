import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { stage } from "../stack/stage";
import { post } from "../test/helpers";
import { Demo } from "./Demo";

it("shows a new mode at once while the plates are paused", async () => {
  stage.setPlaying(false);
  render(<Demo post={{ ...post, program: "lamps" }} />);
  const step = screen.getByRole("button", { name: "One step" });
  for (let i = 0; i < 10; i++) await userEvent.click(step);
  expect(screen.getByText("17 tiles, 1 dark")).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("button", { name: "One lamp for all" }),
  );
  expect(screen.getByText("17 tiles, 0 dark")).toBeInTheDocument();
});
