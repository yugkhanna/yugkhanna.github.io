import { useSyncExternalStore } from "react";
import { stage } from "./stage";

/** Whether the plates are running. */
export const useMotion = () =>
  useSyncExternalStore(stage.subscribe, stage.isPlaying);
