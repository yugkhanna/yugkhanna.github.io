import { Stack } from "../stack/Stack";
import { programs } from "../stack/programs";
import type { Aim, Layer } from "../stack/views";
import styles from "./Figure.module.css";

const layers: Layer[] = (
  ["lamps", "waves", "agents", "attention", "python"] as const
).map((program) => ({ program, topic: programs[program].topic }));
const aim: Aim = { focus: 0, weights: [1, 0, 0, 0, 0] };

/** This post, on top of programs that are still waiting for a post. */
export default function WholeStack() {
  return (
    <div className={styles.crop}>
      <Stack layers={layers} aim={aim} className={styles.stack} />
    </div>
  );
}
