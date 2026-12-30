import { useEffect, useRef } from "react";
import styles from "./canvas.module.css";
import { stage } from "./stage";
import { type Aim, type Layer, StackView } from "./views";

interface Props {
  /** Top layer first. Keep the same array between renders, or the stack starts over. */
  layers: Layer[];
  /** What the question matched. Leave it out while the answer is loading. */
  aim: Aim | undefined;
  className?: string | undefined;
}

/** The tall stack of plates on the home page. */
export function Stack({ layers, aim, className = "" }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<StackView>(null);

  useEffect(() => {
    if (!canvas.current || layers.length === 0) return;
    view.current = new StackView(canvas.current, layers);
    return stage.add(view.current);
  }, [layers]);

  useEffect(() => {
    if (aim === undefined) return;
    view.current?.aim(aim);
    stage.refresh();
  }, [layers, aim]);

  return (
    <canvas
      ref={canvas}
      className={`${styles.canvas} ${className}`}
      role="img"
      aria-label="A tall stack of model plates, each running a small program. The plates that match your question light up."
    />
  );
}
