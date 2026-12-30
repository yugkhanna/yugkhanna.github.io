import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { post, renderAt, stubApi } from "./test/helpers";

describe("App", () => {
  it("moves between pages from the navigation", async () => {
    renderAt("/");
    await userEvent.click(screen.getByRole("link", { name: "Work" }));
    expect(screen.getByRole("heading", { name: "Work" })).toBeInTheDocument();
  });

  it("opens a post from the blog index", async () => {
    stubApi({ "/api/posts": [post], "/api/posts/a-post": post });
    renderAt("/blog");
    await userEvent.click(await screen.findByRole("link", { name: "A post" }));
    expect(await screen.findByText("The body")).toBeInTheDocument();
  });

  it("says when there are no posts", async () => {
    stubApi({ "/api/posts": [] });
    renderAt("/blog");
    expect(await screen.findByText("No posts yet.")).toBeInTheDocument();
  });

  it("reports a failed request", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    renderAt("/blog");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load the posts.",
    );
  });

  it.each(["/nowhere", "/blog/missing"])(
    "shows not found at %s",
    async (path) => {
      stubApi({});
      renderAt(path);
      expect(
        await screen.findByRole("heading", { name: "Page not found" }),
      ).toBeInTheDocument();
    },
  );
});
