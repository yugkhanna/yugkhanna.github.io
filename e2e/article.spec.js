import { expect, test } from "@playwright/test";

/** The number of different colours in a canvas. An empty one has a single colour. */
const countColours = (canvas) =>
  canvas.evaluate((element) => {
    const { data } = element
      .getContext("2d")
      .getImageData(0, 0, element.width, element.height);
    return new Set(new Uint32Array(data.buffer)).size;
  });

test("the experiment runs in an article and hands the site its surface back", async ({
  page,
}) => {
  await page.goto("/blog/newer-post");
  const figure = page.locator("figure");
  const result = figure.getByRole("status");
  const run = figure.getByRole("button", { name: "Try to break it" });

  await run.click();
  await expect(result).toContainText("17 plates on 17 surfaces.");
  await expect(result).toContainText("Dark: 1.");
  const plates = figure.locator("canvas");
  expect(await countColours(plates.nth(0))).toBe(1);
  expect(await countColours(plates.nth(16))).toBeGreaterThan(50);

  await figure.getByRole("button", { name: "One shared surface" }).click();
  await run.click();
  await expect(result).toContainText("17 plates on 1 surface. Every plate is lit.");

  // Still moving with WebGL, and not on the fallback, which starts paused.
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  const post = page.locator("article canvas").first();
  const before = await post.evaluate((canvas) => canvas.toDataURL());
  await expect
    .poll(() => post.evaluate((canvas) => canvas.toDataURL()))
    .not.toBe(before);
});

test("an agent can run the experiment on that article only", async ({ page }) => {
  await page.addInitScript(() => {
    window.tools = new Map();
    document.modelContext = {
      registerTool: (tool, { signal }) => {
        window.tools.set(tool.name, tool);
        signal.addEventListener("abort", () => window.tools.delete(tool.name));
        return Promise.resolve();
      },
    };
  });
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
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect.poll(hasTool).toBe(false);
});
