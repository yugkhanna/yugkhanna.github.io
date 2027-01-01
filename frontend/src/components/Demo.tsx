import { useState, useSyncExternalStore } from "react";
import type { PostSummary } from "../lib/api";
import { Plate } from "../stack/Plate";
import { programs } from "../stack/programs";
import { Simulation } from "../stack/simulation";
import { stage } from "../stack/stage";
import { useMotion } from "../stack/useMotion";
import { Button } from "./Button";
import styles from "./Demo.module.css";

/** The large plate at the top of a post, with buttons to run it differently. */
export function Demo({ post }: { post: PostSummary }) {
  const { modes } = programs[post.program];
  const [simulation] = useState(() => new Simulation(post.program));
  const [mode, setMode] = useState(modes?.initial ?? 0);
  const status = useSyncExternalStore(
    simulation.subscribe,
    simulation.getStatus,
  );
  const isPlaying = useMotion();

  return (
    <>
      <Plate
        program={post.program}
        topic={post.topic}
        simulation={simulation}
        className={styles.plate}
      />
      <div className={styles.controls}>
        {modes?.names.map((name, index) => (
          <Button
            key={name}
            aria-pressed={index === mode}
            onClick={() => {
              setMode(index);
              simulation.setMode(index);
              // Shows the change even while the plates are paused.
              if (!isPlaying) simulation.advance(1);
              stage.refresh();
            }}
          >
            {name}
          </Button>
        ))}
        {!isPlaying && (
          <Button
            onClick={() => {
              simulation.advance(1);
              stage.refresh();
            }}
          >
            One step
          </Button>
        )}
        <Button
          onClick={() => {
            stage.setPlaying(!isPlaying);
          }}
        >
          {isPlaying ? "Pause" : "Play"}
        </Button>
        {status && <span className={styles.status}>{status}</span>}
      </div>
      <p className={styles.caption}>{modes?.caption ?? post.summary}</p>
    </>
  );
}
