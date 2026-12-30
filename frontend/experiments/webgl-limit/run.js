// Runs the whole experiment and writes results.json. See README.md.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus } from "node:os";
import process from "node:process";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const { chromium } = createRequire(here("../../../e2e/package.json"))(
  "@playwright/test",
);

const COUNTS = [1, 4, 8, 12, 16, 17, 20, 24, 32];
const POSTS = 17;
const PORT = 5311;
const SITE = `http://localhost:${PORT}`;
const PROGRAMS = ["waves", "cache", "agents", "life", "sort"];
const TOPICS = ["software", "agents", "models"];

const vite = (command, plates, ...options) =>
  spawn(
    process.execPath,
    [
      here("../../node_modules/vite/bin/vite.js"),
      command,
      "--config",
      here("vite.config.js"),
      ...options,
    ],
    {
      cwd: here("../.."),
      env: { ...process.env, PLATES: plates },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );

/** Builds and serves the site as visitors get it. Answers with a function that stops it. */
async function serve(plates) {
  const [code] = await once(vite("build", plates), "exit");
  if (code !== 0) throw new Error("The build failed");
  const server = vite(
    "preview",
    plates,
    "--port",
    String(PORT),
    "--strictPort",
  );
  await once(server.stdout, "data");
  return async () => {
    server.kill();
    await once(server, "exit");
  };
}

/** Post 17 is the newest, one a month, and the API lists the newest first. */
const posts = Array.from({ length: POSTS }, (_, index) => {
  const number = POSTS - index;
  const date = new Date(Date.UTC(2027, number, 1)).toISOString().slice(0, 10);
  return {
    slug: `post-${number}`,
    title: `Post ${number}`,
    summary: "A made-up post, to fill the page.",
    answer: "",
    published_at: date,
    topic: TOPICS[number % 3],
    program: PROGRAMS[number % 5],
    tags: [],
    suggestion: null,
    sample: false,
    reading_minutes: 5,
  };
});

/** Opens the real blog page with 17 posts, and lists the posts whose plates are blank. */
async function openBlog(browser, screenshot) {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 560 },
  });
  page.setDefaultTimeout(10_000);
  await page.route("**/api/**", (route) =>
    route.request().url().endsWith("/api/posts")
      ? route.fulfill({ json: posts })
      : route.fulfill({ status: 404, json: {} }),
  );
  await page.goto(`${SITE}/blog`);
  await page.getByRole("heading", { name: "Post 17" }).waitFor();
  const layers = page.locator("li", { has: page.locator("h2") });
  const blank = [];
  for (let index = 0; index < POSTS; index++) {
    const layer = layers.nth(index);
    const plate = layer.locator("canvas");
    await plate.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const colours = await plate.evaluate((canvas) => {
      // Copied first, because a canvas can only be read through the kind of context it has.
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const target = copy.getContext("2d");
      target.drawImage(canvas, 0, 0);
      const { data } = target.getImageData(0, 0, copy.width, copy.height);
      return new Set(new Uint32Array(data.buffer)).size;
    });
    if (colours < 10) blank.push(await layer.locator("h2").innerText());
  }
  await layers.first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await page.screenshot({ path: here(screenshot) });
  await page.close();
  return blank;
}

let stop = await serve("own");
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
try {
  const blankWithOwnSurfaces = await openBlog(browser, "blog-own.png");
  await stop();
  stop = await serve("");

  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  const openBench = async () => {
    await page.goto(`${SITE}/experiments/webgl-limit/bench.html`);
    await page.waitForFunction(() => window.bench);
  };
  const runs = [];
  for (const plates of COUNTS)
    for (const method of ["own", "shared", "canvas"]) {
      // The plain canvas has no surfaces to run out of, so only its speed matters.
      if (method === "canvas" && plates > 16) continue;
      await openBench();
      runs.push(
        await page.evaluate(
          (args) => window.bench.run(...args),
          [method, plates],
        ),
      );
    }
  const eviction = [];
  for (const drawnAgain of [[], [0], [0, 1, 2]]) {
    await openBench();
    eviction.push(
      await page.evaluate((list) => window.bench.whichIsLost(list), drawnAgain),
    );
  }
  const graphics = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
  });
  await page.close();

  const results = {
    measured: new Date().toISOString().slice(0, 10),
    browser: `Chromium ${browser.version()}`,
    graphics,
    processor: cpus()[0]?.model ?? "unknown",
    blogPage: {
      posts: POSTS,
      blankWithOwnSurfaces,
      blankWithSharedSurface: await openBlog(browser, "blog-shared.png"),
    },
    eviction,
    runs,
  };
  writeFileSync(here("results.json"), `${JSON.stringify(results, null, 2)}\n`);
  console.log(results.blogPage, eviction);
  console.table(runs.map((run) => ({ ...run, lost: run.lost.length })));
} finally {
  await browser.close();
  await stop();
}
