import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../components/Button";
import { useTheme } from "../theme/useTheme";
import { registerTools } from "../webmcp/useWebMcp";
import styles from "./Figure.module.css";
import { Slider } from "./Slider";
import {
  MAX_PLATES,
  type Method,
  type Result,
  runExperiment,
} from "./experiment";

const METHODS: { id: Method; name: string }[] = [
  { id: "one_each", name: "A surface each" },
  { id: "shared", name: "One shared surface" },
];
const isMethod = (value: unknown): value is Method =>
  METHODS.some(({ id }) => id === value);

const listOf = (numbers: number[]) =>
  new Intl.ListFormat("en-GB").format(numbers.map(String));

function describe({ plates, surfaces, dark }: Result) {
  const opened = `${String(plates)} plates on ${String(surfaces)} ${surfaces === 1 ? "surface" : "surfaces"}.`;
  if (dark.length === 0) return `${opened} Every plate is lit.`;
  const lit = String(plates - dark.length);
  return `${opened} Your browser kept ${lit}. Dark: ${listOf(dark)}.`;
}

/** Runs the experiment from the article in the reader's own browser. */
export default function BreakTheBlog() {
  const theme = useTheme();
  const [plates, setPlates] = useState(17);
  const [method, setMethod] = useState<Method>("one_each");
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<Result | "no WebGL" | "failed" | null>(
    null,
  );
  const root = useRef<HTMLDivElement>(null);
  const running = useRef<AbortController>(null);

  const run = useCallback(
    async (count: number, how: Method) => {
      if (running.current) throw new Error("The experiment is already running");
      const controller = new AbortController();
      running.current = controller;
      setPlates(count);
      setMethod(how);
      setResult(null);
      setIsRunning(true);
      try {
        const canvases = [...(root.current?.querySelectorAll("canvas") ?? [])];
        const outcome = await runExperiment(
          canvases.slice(0, count),
          how,
          theme,
          controller.signal,
        );
        setResult(outcome ?? "no WebGL");
        return outcome;
      } catch (error) {
        setResult("failed");
        throw error;
      } finally {
        running.current = null;
        setIsRunning(false);
      }
    },
    [theme],
  );

  useEffect(() => () => running.current?.abort(), []);

  useEffect(
    () =>
      registerTools([
        {
          name: "run_plate_experiment",
          description:
            "Run this article's experiment in the reader's own browser, while they watch. It draws plates with a WebGL surface each, or with one shared surface, and returns which plates went dark. Takes about a second.",
          inputSchema: {
            type: "object",
            properties: {
              plates: { type: "integer", minimum: 1, maximum: MAX_PLATES },
              method: { type: "string", enum: METHODS.map(({ id }) => id) },
            },
            required: ["plates", "method"],
          },
          execute: async (input) => {
            const { plates: count, method: how } = input;
            if (
              typeof count !== "number" ||
              !Number.isInteger(count) ||
              count < 1 ||
              count > MAX_PLATES
            )
              throw new Error(
                `plates must be a whole number from 1 to ${String(MAX_PLATES)}`,
              );
            if (!isMethod(how))
              throw new Error("method must be one_each or shared");
            root.current?.scrollIntoView({ block: "center" });
            const outcome = await run(count, how);
            if (!outcome) throw new Error("This browser has no WebGL");
            return JSON.stringify(outcome);
          },
        },
      ]),
    [run],
  );

  const dark = result && typeof result !== "string" ? result.dark : [];
  return (
    <div ref={root}>
      <div role="group" aria-label="Method" className={styles.controls}>
        {METHODS.map(({ id, name }) => (
          <Button
            key={id}
            aria-pressed={id === method}
            disabled={isRunning}
            onClick={() => {
              setMethod(id);
              setResult(null);
            }}
          >
            {name}
          </Button>
        ))}
      </div>
      <Slider
        label="Plates"
        value={plates}
        min={1}
        max={MAX_PLATES}
        disabled={isRunning}
        onChange={(count) => {
          setPlates(count);
          setResult(null);
        }}
      />
      <Button
        disabled={isRunning}
        onClick={() => {
          run(plates, method).catch((error: unknown) => {
            console.warn("The experiment stopped", error);
          });
        }}
      >
        {isRunning ? "Running…" : "Try to break it"}
      </Button>
      <div className={styles.grid} aria-hidden="true">
        {Array.from({ length: MAX_PLATES }, (_, index) => (
          <div
            key={index}
            hidden={index >= plates}
            className={
              dark.includes(index + 1)
                ? `${styles.cell} ${styles.dark}`
                : styles.cell
            }
          >
            <canvas width={240} height={160} />
            <span>{index + 1}</span>
          </div>
        ))}
      </div>
      <p role="status" className={styles.result}>
        {result === "failed" &&
          "The experiment stopped before it finished. Keep this page open and try again."}
        {result === "no WebGL" &&
          "This browser has no WebGL, so there is nothing to break. In Chromium, 17 plates with a surface each left 1 dark."}
        {result && typeof result !== "string" && describe(result)}
      </p>
    </div>
  );
}
