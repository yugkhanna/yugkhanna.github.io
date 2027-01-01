import { useEffect, useMemo, useRef } from "react";
import type { ProgramName, Topic } from "../lib/api";
import styles from "./canvas.module.css";
import { programs } from "./programs";
import { Simulation } from "./simulation";
import { stage } from "./stage";
import { PlateView } from "./views";

interface Props {
  program: ProgramName;
  /** Sets the colour. The program's own topic is used when this is left out. */
  topic?: Topic;
  /** Says what the plate shows. Pass "" when the text beside it already does. */
  label?: string;
  muted?: boolean;
  /** Pass one in to control it from outside. */
  simulation?: Simulation;
  /** Set when another plate on the page already runs the same simulation. */
  isCopy?: boolean;
  className?: string | undefined;
}

/** One plate, running one program. */
export function Plate({
  program,
  topic = programs[program].topic,
  label = programs[program].label,
  muted = false,
  simulation: given,
  isCopy = false,
  className = "",
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const simulation = useMemo(
    () => given ?? new Simulation(program),
    [given, program],
  );

  useEffect(() => {
    if (canvas.current)
      return stage.add(
        new PlateView(canvas.current, simulation, topic, isCopy),
      );
  }, [simulation, topic, isCopy]);

  useEffect(() => {
    simulation.setMuted(muted);
    stage.refresh();
  }, [simulation, muted]);

  return (
    <canvas
      ref={canvas}
      className={`${styles.canvas} ${className}`}
      {...(label === ""
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": label })}
    />
  );
}
