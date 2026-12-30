import { useEffect, useRef } from "react";
import type { ProgramName, Topic } from "../../src/lib/api";
import { BoxList } from "../../src/stack/boxes";
import { Simulation } from "../../src/stack/simulation";
import { PlateView } from "../../src/stack/views";
import { createWebglRenderer } from "../../src/stack/webglRenderer";
import { themes } from "../../src/theme/themes";

/**
 * The obvious way to build a plate, which the site does not use: every plate opens a WebGL
 * surface of its own and draws while it is on the screen. vite.config.ts swaps it in for
 * src/stack/Plate.tsx, so everything else on the page is the real site.
 */
export function Plate({
  program,
  topic = "software",
  className = "",
}: {
  program: ProgramName;
  topic?: Topic;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    if (!surface) return;
    const renderer = createWebglRenderer(() => {
      surface.dataset.lost = "true";
    }, surface);
    if (!renderer) return;
    renderer.setTheme(themes[0]);
    const view = new PlateView(surface, new Simulation(program), topic);
    const boxes = new BoxList();
    let request = 0;
    const frame = () => {
      request = requestAnimationFrame(frame);
      const { width, height, top, bottom } = surface.getBoundingClientRect();
      if (bottom < 0 || top > window.innerHeight) return;
      view.update({ seconds: 1 / 60, steps: 0, still: false });
      boxes.clear();
      view.fill(boxes);
      renderer.draw(
        surface,
        boxes,
        { yaw: view.yaw(0), ...view.camera(width, height) },
        { width, height, pixelRatio: 1 },
      );
    };
    frame();
    return () => {
      cancelAnimationFrame(request);
    };
  }, [program, topic]);

  return <canvas ref={canvas} className={className} data-plate={program} />;
}
