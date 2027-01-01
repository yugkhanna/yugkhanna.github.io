# How many plates can a page hold?

The experiment behind "Every post on this blog is a running program". It compares three ways to
draw the site's plates:

- `own`: every plate opens a WebGL surface of its own.
- `shared`: one hidden surface draws every plate and copies the picture out, as the site does.
- `canvas`: no WebGL, only the site's plain 2D fallback.

`run.js` does two things and writes `results.json`, which the article's charts read:

1. It builds the real site twice, once with `OwnPlate.tsx` in place of `src/stack/Plate.tsx`, opens
   the blog page with 17 made-up posts, and lists the plates that are blank.
2. It opens `bench.html` with 1 to 32 plates, times them and counts the surfaces the browser took
   back.

```bash
cd frontend && npm ci && cd ../e2e && npm ci && npx playwright install chromium
node ../frontend/experiments/webgl-limit/run.js
```

It takes about a minute and a half. Set `CHROMIUM` to use a browser that is already installed.
The two screenshots it saves were made into `public/blog/*.webp`.

The committed results come from a cloud machine without a graphics card, where the processor does
the graphics card's work. Compare the methods with each other, and don't read the times as what a
laptop or phone would take.
