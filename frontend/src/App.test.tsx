import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  answerTo,
  olderPost,
  post,
  profile,
  renderAt,
  site,
  stubApi,
} from "./test/helpers";

describe("App", () => {
  it("moves between pages from the navigation", async () => {
    stubApi(site);
    renderAt("/");
    await userEvent.click(screen.getByRole("link", { name: "Blog" }));
    expect(
      await screen.findByRole("heading", { name: "Blog", level: 1 }),
    ).toBeInTheDocument();
  });

  it("shows the profile links in the footer", async () => {
    stubApi(site);
    renderAt("/");
    expect(await screen.findByRole("link", { name: "GitHub" })).toHaveAttribute(
      "href",
      "https://example.com/github",
    );
  });

  it("switches themes and remembers the choice", async () => {
    stubApi(site);
    renderAt("/");
    const midnight = screen.getByRole("button", { name: "Midnight colours" });
    await userEvent.click(midnight);
    expect(midnight).toHaveAttribute("aria-pressed", "true");
    expect(
      document.documentElement.style.getPropertyValue("--background"),
    ).toBe("#181C3B");
    expect(localStorage.getItem("theme")).toBe("Midnight");
  });

  it.each(["/nowhere", "/work", "/blog/missing"])(
    "shows not found at %s",
    async (path) => {
      stubApi({});
      renderAt(path);
      expect(
        await screen.findByRole("heading", { name: "Nothing at this depth" }),
      ).toBeInTheDocument();
    },
  );
});

describe("home page", () => {
  it("puts the newest article in the band", async () => {
    stubApi(site);
    renderAt("/");
    const band = (await screen.findByText("Latest article")).closest("section");
    expect(
      within(band as HTMLElement).getByRole("link", { name: "A post" }),
    ).toHaveAttribute("href", "/blog/a-post");
  });

  it("answers the first suggestion before anyone asks", async () => {
    stubApi(site);
    renderAt("/");
    expect(await screen.findByText("The answer.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "A post" })).toHaveAttribute(
      "href",
      "/blog/a-post",
    );
    expect(
      screen.getByText("90% match. Then “An older post”, 10%."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Agents" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("offers no choice of questions while there is only one", async () => {
    stubApi({ ...site, "/api/posts": [post] });
    renderAt("/");
    expect(await screen.findByText("The answer.")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Agents" }),
    ).not.toBeInTheDocument();
  });

  it("asks what the visitor types", async () => {
    const answer = answerTo("caching & bugs");
    answer.matches = [{ ...olderPost, share: 1 }];
    stubApi({ ...site, "/api/ask?q=caching%20%26%20bugs": answer });
    renderAt("/");
    await userEvent.type(
      await screen.findByLabelText("Ask the stack"),
      "caching & bugs{Enter}",
    );
    expect(await screen.findByText("The older answer.")).toBeInTheDocument();
    expect(screen.queryByText(/% match/)).not.toBeInTheDocument();
  });

  it("shows the question that it answers in the box", async () => {
    stubApi(site);
    renderAt("/?q=How%20do%20agents%20work%3F");
    const box = await screen.findByLabelText("Ask the stack");
    expect(box).toHaveValue("How do agents work?");
    await userEvent.click(screen.getByRole("button", { name: "Caching" }));
    expect(box).toHaveValue("How does caching work?");
  });

  it("asks the same question again after an error", async () => {
    stubApi(site);
    renderAt("/?q=caching");
    expect(
      await screen.findByText(/The stack could not answer/),
    ).toBeInTheDocument();
    stubApi({ ...site, "/api/ask?q=caching": answerTo("caching") });
    await userEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(await screen.findByText("The answer.")).toBeInTheDocument();
  });

  it("says when nothing matches", async () => {
    stubApi({
      ...site,
      "/api/ask?q=bread": { question: "bread", matches: [] },
    });
    renderAt("/?q=bread");
    expect(
      await screen.findByText("Nothing in the stack about that yet."),
    ).toBeInTheDocument();
  });

  it("hides the question box until there are posts", async () => {
    stubApi({ ...site, "/api/posts": [] });
    renderAt("/");
    expect(await screen.findByText("The introduction")).toBeInTheDocument();
    expect(screen.queryByLabelText("Ask the stack")).not.toBeInTheDocument();
  });
});

describe("home page summary", () => {
  it("tells the visitor about Yug and offers a call", async () => {
    stubApi(site);
    renderAt("/");
    expect(await screen.findByText("A highlight")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Work with me" })).toHaveAttribute(
      "href",
      "/consulting",
    );
    expect(
      screen.getByRole("link", { name: "Book a 15 min consultation" }),
    ).toHaveAttribute("href", "https://example.com/book");
  });

  it("leaves out the call until there is a booking page", async () => {
    stubApi({
      ...site,
      "/api/profile": { ...profile, booking_url: null },
    });
    renderAt("/");
    expect(await screen.findByText("The introduction")).toBeInTheDocument();
    expect(
      screen.queryByText(/Book a 15 min consultation/),
    ).not.toBeInTheDocument();
  });

  it("never links to a placeholder", async () => {
    stubApi({
      ...site,
      "/api/profile": { ...profile, booking_url: "[your booking link]" },
    });
    renderAt("/");
    const [button] = await screen.findAllByText("Book a 15 min consultation");
    expect(button).not.toHaveAttribute("href");
  });
});

describe("consulting page", () => {
  it("opens from the navigation and offers a call and a message", async () => {
    stubApi({
      ...site,
      "/api/profile": {
        ...profile,
        links: [{ label: "Email", url: "mailto:yug@example.com" }],
      },
    });
    renderAt("/");
    await userEvent.click(screen.getByRole("link", { name: "Consulting" }));
    expect(
      await screen.findByRole("heading", {
        name: "Engineering consulting",
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Ongoing work is on a retainer."),
    ).toBeInTheDocument();
    for (const button of await screen.findAllByRole("link", {
      name: "Book a 15 min consultation",
    }))
      expect(button).toHaveAttribute("href", "https://example.com/book");
    await userEvent.click(
      screen.getByRole("button", { name: "Send a message" }),
    );
    expect(screen.getByLabelText("What’s on your mind?")).toBeVisible();
  });

  it("says so when the ways to get in touch do not load", async () => {
    stubApi({});
    renderAt("/consulting");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The ways to get in touch didn’t load.",
    );
    expect(screen.queryByText("Send a message")).not.toBeInTheDocument();
  });
});

describe("sending a message", () => {
  const withEmail = {
    ...site,
    "/api/profile": {
      ...profile,
      links: [{ label: "Email", url: "mailto:yug@example.com" }],
    },
  };
  const canSend = {
    ...withEmail,
    "/api/features": { agent: false, call_prep: false, messages: true },
  };
  const write = async () => {
    renderAt("/");
    await userEvent.click(
      await screen.findByRole("button", { name: "Send a message" }),
    );
    await userEvent.type(
      screen.getByLabelText("What’s on your mind?"),
      "Hi & hello",
    );
  };
  const send = async () => {
    await userEvent.type(await screen.findByLabelText("Your name"), "Sam");
    await userEvent.type(
      screen.getByLabelText("Your email"),
      "sam@example.com",
    );
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
  };

  it("sends it and says so", async () => {
    stubApi({
      ...canSend,
      "/api/messages": new Response(null, { status: 204 }),
    });
    await write();
    await send();
    expect(await screen.findByText(/^Sent\./)).toBeInTheDocument();
    const [, request] =
      vi.mocked(fetch).mock.calls.find(([path]) => path === "/api/messages") ??
      [];
    expect(JSON.parse(request?.body as string)).toEqual({
      message: "Hi & hello",
      name: "Sam",
      email: "sam@example.com",
      website: "",
    });
    expect(
      screen.getByText("Replies will go to sam@example.com."),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Write another message" }),
    );
    expect(screen.getByLabelText("What’s on your mind?")).toHaveValue("");
  });

  it("needs a name, an address and a message", async () => {
    stubApi(canSend);
    await write();
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    for (const field of ["Your name", "Your email", "What’s on your mind?"])
      expect(screen.getByLabelText(field)).toBeRequired();
    expect(fetch).not.toHaveBeenCalledWith("/api/messages", expect.anything());
  });

  it("says what to check when the site refuses it", async () => {
    stubApi({
      ...canSend,
      "/api/messages": new Response(null, { status: 422 }),
    });
    await write();
    await send();
    expect(await screen.findByText(/Check your name/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "send it from your email app" }),
    ).toBeInTheDocument();
  });

  it("keeps the message and offers the email app when sending fails", async () => {
    stubApi({
      ...canSend,
      "/api/messages": new Response(null, { status: 503 }),
    });
    await write();
    await send();
    expect(
      await screen.findByRole("link", { name: "send it from your email app" }),
    ).toHaveAttribute(
      "href",
      "mailto:yug@example.com?subject=Hello%20from%20your%20website&body=Hi%20%26%20hello",
    );
    expect(screen.getByLabelText("What’s on your mind?")).toHaveValue(
      "Hi & hello",
    );
  });

  it("uses the email app until the site can send", async () => {
    stubApi(withEmail);
    await write();
    expect(
      screen.getByRole("button", { name: "Continue in your email app" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();
    expect(screen.getByText(/Write to yug@example\.com/)).toBeInTheDocument();
  });

  it("is not offered without an address", async () => {
    stubApi(site);
    renderAt("/");
    await screen.findByText("Stuck on something?");
    expect(screen.queryByText("Send a message")).not.toBeInTheDocument();
  });
});

describe("blog page", () => {
  it("shows posts on a thread, with a mark for each quiet month", async () => {
    stubApi(site);
    renderAt("/blog");
    await screen.findByRole("heading", { name: "A post" });
    expect(
      screen
        .getAllByRole("listitem", { hidden: true })
        .map((item) => item.querySelector("h2, span")?.textContent),
    ).toEqual([
      expect.stringContaining("2 Jan 2026"),
      "December 2025",
      "November",
      expect.stringContaining("2 Oct 2025"),
    ]);
  });

  it("marks every month of a gap longer than a year", async () => {
    const complaints = vi.spyOn(console, "error");
    stubApi({
      ...site,
      "/api/posts": [post, { ...olderPost, published_at: "2024-10-02" }],
    });
    renderAt("/blog");
    await screen.findByRole("heading", { name: "A post" });
    expect(screen.getAllByText("November")).toHaveLength(2);
    expect(complaints).not.toHaveBeenCalled();
  });

  it("switches off plates from other topics", async () => {
    stubApi(site);
    renderAt("/blog");
    const topics = await screen.findByRole("group", { name: "Topic" });
    const software = within(topics).getByRole("button", { name: "Software" });
    await userEvent.click(software);
    expect(software).toHaveAttribute("aria-pressed", "true");
    const [newer, older] = screen.getAllByRole("listitem");
    expect(newer?.className).toMatch(/off/);
    expect(older?.className).not.toMatch(/off/);
  });

  it("keeps the first post simple", async () => {
    stubApi({ ...site, "/api/posts": [post] });
    renderAt("/blog");
    await screen.findByRole("heading", { name: "A post" });
    expect(
      screen.queryByRole("group", { name: "Topic" }),
    ).not.toBeInTheDocument();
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
});

describe("post page", () => {
  it("opens from the blog and leads to the next one down", async () => {
    stubApi(site);
    renderAt("/blog");
    await userEvent.click(
      await screen.findByRole("link", { name: "Read the article: A post" }),
    );
    expect(await screen.findByText("The body")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: /An older post/ }));
    expect(await screen.findByText("The older body")).toBeInTheDocument();
    expect(screen.queryByText("One layer down")).not.toBeInTheDocument();
  });

  it("renders Markdown and leaves out raw HTML", async () => {
    const body = "## A heading\n\n`code`\n\n<script>bad()</script>";
    stubApi({ "/api/posts/a-post": { ...post, body_markdown: body } });
    renderAt("/blog/a-post");
    expect(
      await screen.findByRole("heading", { name: "A heading", level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByText("code").tagName).toBe("CODE");
    expect(document.querySelector("main script")).toBeNull();
  });

  it("offers a way back to the top once the reader is a screen down", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockReturnValue(undefined);
    stubApi(site);
    renderAt("/blog/a-post");
    const title = await screen.findByRole("heading", { name: "A post" });
    const name = "Back to the top";
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();

    vi.stubGlobal("scrollY", window.innerHeight + 1);
    fireEvent.scroll(window);
    await userEvent.click(screen.getByRole("button", { name }));
    expect(scrollTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ top: 0 }),
    );
    expect(title).toHaveFocus();

    vi.stubGlobal("scrollY", 0);
    fireEvent.scroll(window);
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });

  it("starts still without fast drawing, and moves one step at a time", async () => {
    stubApi(site);
    renderAt("/blog/a-post");
    const step = await screen.findByRole("button", { name: "One step" });
    const before = Number.parseInt(screen.getByText(/of 3 found/).textContent);
    await userEvent.click(step);
    expect(screen.getByText(/of 3 found/)).toHaveTextContent(
      `${String(before + 1)} steps`,
    );
  });

  it("switches how the demo runs", async () => {
    stubApi(site);
    renderAt("/blog/a-post");
    const guessing = await screen.findByRole("button", { name: "Guessing" });
    await userEvent.click(guessing);
    expect(guessing).toHaveAttribute("aria-pressed", "true");
  });
});
