import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, it, vi } from "vitest";
import { stubApi } from "../test/helpers";
import { Layout } from "./Layout";

function Broken(): never {
  throw new Error("This file is gone");
}

it("keeps the menu when a page can't load", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  stubApi({});
  render(
    <MemoryRouter initialEntries={["/broken"]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="broken" element={<Broken />} />
          <Route path="blog" element={<p>The blog</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("could not load");
  await userEvent.click(screen.getByRole("link", { name: "Blog" }));
  expect(screen.getByText("The blog")).toBeInTheDocument();
});
