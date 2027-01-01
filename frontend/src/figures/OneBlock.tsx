import { useEffect, useRef, useState } from "react";
import { topicIndex } from "../lib/topics";
import { type BoxList, COLUMN_HEIGHT } from "../stack/boxes";
import canvasStyles from "../stack/canvas.module.css";
import { stage } from "../stack/stage";
import { type Tick, View } from "../stack/views";
import styles from "./Figure.module.css";
import { Slider } from "./Slider";

const SLAB = { width: 3, height: 0.5 };

class BlockView extends View {
  value = 0;
  glow = 0;
  private shownValue = 0;
  private shownGlow = 0;

  update({ seconds, still }: Tick) {
    const amount = still ? 1 : 1 - Math.pow(0.0008, seconds);
    this.shownValue += (this.value - this.shownValue) * amount;
    this.shownGlow += (this.glow - this.shownGlow) * amount;
  }

  fill(boxes: BoxList) {
    const { width, height } = SLAB;
    const edge = -width / 2;
    const topic = topicIndex("software");
    boxes.add(edge, -height, edge, width, height, width, 0, 0.18, 0, topic);
    boxes.add(
      -0.45,
      0,
      -0.45,
      0.9,
      Math.max(0.06, this.shownValue * COLUMN_HEIGHT),
      0.9,
      this.shownGlow,
      0,
      0,
      topic,
    );
  }

  camera(width: number, height: number) {
    return { scale: Math.min(width / 5, height / 8.2), centreY: 2.4 };
  }
}

export default function OneBlock() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<BlockView>(null);
  const [value, setValue] = useState(0.6);
  const [glow, setGlow] = useState(1);

  useEffect(() => {
    if (!canvas.current) return;
    view.current = new BlockView(canvas.current);
    return stage.add(view.current);
  }, []);

  useEffect(() => {
    if (!view.current) return;
    view.current.value = value;
    view.current.glow = glow;
    stage.refresh();
  }, [value, glow]);

  return (
    <>
      <canvas
        ref={canvas}
        className={`${canvasStyles.canvas} ${styles.block}`}
        role="img"
        aria-label={`One block on a small base. Its value is ${String(value)}, so it is ${String(value * 100)}% of full height.`}
      />
      <Slider
        label="Value"
        value={value}
        max={1}
        step={0.05}
        onChange={setValue}
      />
      <Slider
        label="Busy now"
        value={glow}
        max={1}
        step={0.05}
        onChange={setGlow}
      />
    </>
  );
}
