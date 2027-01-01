import { expect, test } from "@playwright/test";

/** The number of different colours in a canvas. An empty one has a single colour. */
const countColours = (canvas) =>
  canvas.evaluate((element) => {
    const { data } = element
      .getContext("2d")
      .getImageData(0, 0, element.width, element.height);
    return new Set(new Uint32Array(data.buffer)).size;
  });

test("a visitor can go from the home page to a post", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Blog", exact: true }).click();
  await expect(page.getByText("Deeper is older")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Newer test post",
    "Older test post",
  ]);
  await expect(page.getByText("May", { exact: true })).toBeVisible();
  await page
    .getByRole("link", { name: "Read the article: Newer test post" })
    .click();
  await expect(page.getByText("Newer body.")).toBeVisible();
  await expect(page).toHaveTitle("Newer test post | Yug Khanna");
});

test("a post opens from its own address", async ({ page }) => {
  await page.goto("/blog/older-post");
  await expect(
    page.getByRole("heading", { name: "Older test post" }),
  ).toBeVisible();
});

for (const [width, place] of [
  [1280, "below"],
  [390, "above"],
])
  test(`the newest article is ${place} the question at ${width} pixels, also for the keyboard`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const read = page
      .locator("section", { hasText: "Latest article" })
      .getByRole("link", { name: /^Read the article/ });
    const question = page.getByLabel("Ask the stack");
    await expect(read).toBeVisible();
    const [link, box] = [
      await read.boundingBox(),
      await question.boundingBox(),
    ];
    expect(link.y > box.y).toBe(place === "below");
    const follows = await question.evaluate(
      (input, other) =>
        Boolean(
          input.compareDocumentPosition(other) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      await read.elementHandle(),
    );
    expect(follows).toBe(place === "below");
  });

test("a visitor can ask the stack", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("The newer answer.")).toBeVisible();
  await page.getByLabel("Ask the stack").fill("older");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("The older answer.")).toBeVisible();
  await expect(page).toHaveURL("/?q=older");
  await page.goBack();
  await expect(page.getByText("The newer answer.")).toBeVisible();
});

test("a visitor can watch the agent find an answer", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Watch an AI agent answer this" })
    .click();
  const steps = page
    .getByRole("list", { name: "Agent’s steps" })
    .getByRole("listitem");
  await expect(steps).toHaveText([
    "Searched for “agents work” and found 1 post",
    "Read “Newer test post”",
  ]);
  await expect(page.getByText("The recorded test answer.")).toBeVisible();
  await expect(page.getByText(/A replay of a real run/)).toBeVisible();
});

test("asking and preparing a call still work without the AI", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Ask the stack").fill("older");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText(/The agent isn’t available/)).toBeVisible();
  await expect(page.getByText("The older answer.")).toBeVisible();

  await page.getByRole("button", { name: "Prepare for our call" }).click();
  await page.getByLabel("What are you stuck on?").fill("My agent loops");
  await page.getByRole("button", { name: "Draft an agenda" }).click();
  await expect(page.getByLabel("Notes for the call")).toHaveValue(
    "My agent loops",
  );
  await expect(
    page.getByRole("link", { name: "Continue to booking" }),
  ).toHaveAttribute("href", "https://example.com/book?notes=My+agent+loops");
});

test("the live site leaves out placeholders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Summary used by tests only.")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("[");
  await page.goto("/blog/draft-post");
  await expect(
    page.getByRole("heading", { name: "Nothing at this depth" }),
  ).toBeVisible();
});

test("visitors see Harbour first, and their own choice after that", async ({
  page,
}) => {
  const background = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect.poll(background).toBe("rgb(207, 224, 238)");
  await page.getByRole("button", { name: "Midnight colours" }).click();
  await page.reload();
  await expect.poll(background).toBe("rgb(24, 28, 59)");
});

test("plates are drawn", async ({ page }) => {
  await page.goto("/");
  const stack = page.getByRole("img", { name: /stack of model plates/ });
  await expect.poll(() => countColours(stack)).toBeGreaterThan(50);
});

test("a still picture is drawn when there is no WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === "webgl2" ? null : getContext.call(this, type, ...rest);
    };
  });
  await page.goto("/blog/newer-post");
  const plate = page.getByRole("img", { name: /looking for three tools/ });
  await expect.poll(() => countColours(plate)).toBeGreaterThan(50);
  await expect(page.getByRole("button", { name: "Play" })).toHaveCount(2);
});

test("plates stop and stay visible when the browser takes WebGL away", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      const context = getContext.call(this, type, ...rest);
      if (type === "webgl2") window.plateContext = context;
      return context;
    };
  });
  await page.goto("/blog/newer-post");
  await expect(page.getByRole("button", { name: "Pause" })).toHaveCount(2);
  await page.evaluate(() =>
    window.plateContext.getExtension("WEBGL_lose_context").loseContext(),
  );
  await expect(page.getByRole("button", { name: "Play" })).toHaveCount(2);
  const plate = page.getByRole("img", { name: /looking for three tools/ });
  await expect.poll(() => countColours(plate)).toBeGreaterThan(50);
});

test("nothing moves for people who ask for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/blog/newer-post");
  const steps = page.getByText(/of 3 found/);
  await expect(steps).toBeVisible();
  const before = await steps.textContent();
  // Long enough for several steps, if the plate were running.
  await page.waitForTimeout(500);
  await expect(steps).toHaveText(before);
  await page.getByRole("button", { name: "One step" }).click();
  await expect(steps).not.toHaveText(before);
});

test("an AI agent and the person see the same answer", async ({ page }) => {
  // A stand-in for the browser API, which is still an origin trial.
  await page.addInitScript(() => {
    window.agentTools = new Map();
    Object.defineProperty(document, "modelContext", {
      value: {
        registerTool: async (tool, { signal }) => {
          window.agentTools.set(tool.name, tool);
          signal.addEventListener("abort", () =>
            window.agentTools.delete(tool.name),
          );
        },
      },
    });
  });
  await page.goto("/");
  await page.waitForFunction(() => window.agentTools.size === 6);
  const reply = await page.evaluate(() =>
    window.agentTools.get("ask_the_stack").execute({ question: "older" }),
  );
  expect(JSON.parse(reply).matches[0].slug).toBe("older-post");
  await expect(page.getByText("The older answer.")).toBeVisible();
});

for (const width of [320, 361, 375, 390, 768, 1101, 1920])
  test(`pages fit a screen ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/blog", "/blog/newer-post", "/consulting"]) {
      await page.goto(path);
      await expect(page.getByRole("link", { name: "GitHub" })).toBeVisible();
      // The page clips what sticks out, so look at each control and line of text instead.
      const cutOff = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "a, button, input, textarea, p, h1, h2, h3",
          ),
        ]
          .filter((element) => !element.matches(".visually-hidden"))
          .filter((element) => {
            const { left, right, width } = element.getBoundingClientRect();
            return width > 0 && (left < 0 || right > innerWidth + 0.5);
          })
          .map((element) => element.outerHTML),
      );
      expect(cutOff, path).toEqual([]);
    }
  });

test("the first button on the home page leads to Consulting", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Work with me" }).click();
  await expect(page).toHaveURL("/consulting");
});

test("a message needs a name, a real address and words", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const address = `zoe.${"long".repeat(12)}@example.com`;
  // The test site has no address and no key, so these stand in for them.
  await page.route("**/api/profile", (route) =>
    route.fulfill({
      json: {
        name: "Test Person",
        about: [],
        booking_url: null,
        links: [{ label: "Email", url: "mailto:owner@example.com" }],
      },
    }),
  );
  await page.route("**/api/features", (route) =>
    route.fulfill({ json: { agent: false, call_prep: false, messages: true } }),
  );
  const sent = [];
  await page.route("**/api/messages", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Send a message" }).click();
  const name = page.getByLabel("Your name");
  const email = page.getByLabel("Your email");
  const message = page.getByLabel("What’s on your mind?");
  const send = page.getByRole("button", { name: "Send", exact: true });
  const isValid = (field) => field.evaluate((input) => input.checkValidity());

  await message.fill("Hello");
  await send.click();
  for (const [field, bad, good] of [
    [name, ["", " ", "."], "Zoë"],
    [
      email,
      [
        "",
        "zoe",
        "zoe@example",
        "zoe@example..com",
        "zoe@example.c",
        "zoe..z@example.com",
        "zoe@-example.com",
      ],
      address,
    ],
  ]) {
    for (const text of bad) {
      await field.fill(text);
      expect(await isValid(field), `"${text}"`).toBe(false);
      await send.click();
    }
    await field.fill(good);
    expect(await isValid(field)).toBe(true);
  }
  // Copied addresses can bring characters that nobody can see.
  await email.fill(`\u200b${address}`);
  expect(await isValid(email)).toBe(true);
  expect(sent).toEqual([]);
  await send.click();
  const replies = page.getByText(`Replies will go to ${address}.`);
  await expect(replies).toBeVisible();
  const { x, width } = await replies.boundingBox();
  expect(x + width).toBeLessThanOrEqual(320);
  expect(sent).toEqual([
    { message: "Hello", name: "Zoë", email: address, website: "" },
  ]);
  await page.getByRole("button", { name: "Write another message" }).click();
  await expect(name).toBeFocused();
});
