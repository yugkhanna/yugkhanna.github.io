import process from "node:process";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

/** Serves the real site. With PLATES=own, each plate opens its own WebGL surface. */
export default defineConfig({
  root: path("../.."),
  build: {
    outDir: path("dist"),
    emptyOutDir: true,
    rolldownOptions: { input: [path("../../index.html"), path("bench.html")] },
  },
  plugins: [
    react(),
    {
      name: "swap-plate",
      enforce: "pre",
      resolveId: (id) =>
        process.env.PLATES === "own" && id.endsWith("/stack/Plate")
          ? path("OwnPlate.tsx")
          : null,
    },
  ],
});
