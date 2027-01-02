import { expect, test } from "@playwright/test";

/** The number of different colours in a canvas. An empty one has a single colour. */
const countColours = (canvas) =>
  canvas.evaluate((element) => {
    const { data } = element
      .getContext("2d")
      .getImageData(0, 0, element.width, element.height);
    return new Set(new Uint32Array(data.buffer)).size;
  });

/** Stands in for a browser with WebMCP, and keeps the tools that the page offers. */
const offerTools = (page) =>
  page.addInitScript(() => {
    window.tools = new Map();
    document.modelContext = {
      registerTool: (tool, { signal }) => {
        window.tools.set(tool.name, tool);
        signal.addEventListener("abort", () => window.tools.delete(tool.name));
        return Promise.resolve();
      },
    };
  });
/** Test machines have no graphics card, so the processor draws every plate. */
const slow = { timeout: 15_000 };

test("the experiment runs in an article and hands the site its surface back", async ({
  page,
}) => {
  await page.goto("/blog/newer-post");
  const figure = page.locator("figure");
  const result = figure.getByRole("status");
  const run = figure.getByRole("button", { name: "Try to break it" });

  await run.click();
  await expect(result).toContainText("17 plates on 17 surfaces.", slow);
  await expect(result).toContainText("Dark: 1.");
  const plates = figure.locator("canvas");
  expect(await countColours(plates.nth(0))).toBe(1);
  expect(await countColours(plates.nth(16))).toBeGreaterThan(50);

  await figure.getByRole("button", { name: "One shared surface" }).click();
  await run.click();
  await expect(result).toContainText(
    "17 plates on 1 surface. Every plate is lit.",
    slow,
  );

  // Still moving with WebGL, and not on the fallback, which starts paused.
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  const post = page.locator("article canvas").first();
  await post.scrollIntoViewIfNeeded();
  const isMoving = () =>
    post.evaluate(async (canvas) => {
      const before = canvas.toDataURL();
      await new Promise((resolve) => setTimeout(resolve, 300));
      return canvas.toDataURL() !== before;
    });
  await expect.poll(isMoving).toBe(true);
});

test("an agent can run the experiment on that article only", async ({
  page,
}) => {
  await offerTools(page);
  const hasTool = () =>
    page.evaluate(() => window.tools.has("run_plate_experiment"));
  await page.goto("/blog/newer-post");
  await expect.poll(hasTool).toBe(true);
  const answer = await page.evaluate(() =>
    window.tools
      .get("run_plate_experiment")
      .execute({ plates: 18, method: "one_each" }),
  );
  expect(JSON.parse(answer)).toEqual({
    method: "one_each",
    plates: 18,
    surfaces: 18,
    dark: [1, 2],
  });
  // Leaving halfway is an error, and never looks like a result.
  const stopped = await page.evaluate(async () => {
    const answer = window.tools
      .get("run_plate_experiment")
      .execute({ plates: 20, method: "one_each" })
      .catch(() => "stopped");
    document.querySelector('nav a[href="/"]').click();
    return answer;
  });
  expect(stopped).toBe("stopped");
  await expect.poll(hasTool).toBe(false);
});

const callTool = async (page, name, input) => {
  await expect
    .poll(() => page.evaluate((tool) => window.tools.has(tool), name))
    .toBe(true);
  return JSON.parse(
    await page.evaluate(
      ([tool, given]) => window.tools.get(tool).execute(given),
      [name, input],
    ),
  );
};

test("an agent can look up an update, and the reader sees the same one", async ({
  page,
}) => {
  await offerTools(page);
  await page.goto("/blog/older-post");
  const answer = await callTool(page, "inspect_update", {
    server: "@stripe/mcp",
    version: "0.2.3",
  });
  expect(answer.new_powers).toEqual(["host ai.stripe.com"]);
  await expect(page.getByText("Contact ai.stripe.com (new)")).toBeVisible();
});

test("the rush runs in the browser, for a reader and for an agent", async ({
  page,
}) => {
  await offerTools(page);
  await page.goto("/blog/older-post");
  const game = page.locator('[data-figure="run-a-team"]');
  await game.getByRole("button", { name: "Keep my places" }).click();
  await game.getByRole("button", { name: "Start the rush" }).click();
  await expect(game.getByRole("status")).toContainText("It paid.");

  const answer = await callTool(page, "play_rush", {
    rule: "pay",
    strategy: "fake",
  });
  expect(answer.your_wait_seconds).toBeGreaterThan(
    answer.your_wait_if_fair_seconds,
  );
  await expect(game.getByRole("status")).toContainText("It backfired.");
});
