import styles from "../Figure.module.css";
import { realRun } from "./results";

const WIDTH = 640;
const HEIGHT = 310;
const LEFT = 42;
const RIGHT = 12;
const TOP = 30;
const BOTTOM = 50;
/** Seconds, as real.py was told. */
const RUSH = { start: 200 / 60, end: 500 / 60 };

const SERIES = [
  { rule: "none", name: "Open door", colour: "var(--topic-0)" },
  { rule: "line", name: "A line at the entrance", colour: "var(--topic-2)" },
].map((one) => ({
  ...one,
  points: (realRun(one.rule)?.minutes ?? [])
    // The last minute was cut short.
    .slice(0, -1)
    .flatMap(({ seconds }, minute) =>
      seconds === null ? [] : [{ minute: minute + 0.5, seconds }],
    ),
}));
const length = Math.max(...SERIES.map(({ points }) => points.length));
const highest = Math.max(
  ...SERIES.flatMap(({ points }) => points.map(({ seconds }) => seconds)),
);
const top = Math.ceil(highest / 20) * 20;
const xOf = (minute: number) =>
  LEFT + ((WIDTH - LEFT - RIGHT) * minute) / length;
const yOf = (seconds: number) =>
  HEIGHT - BOTTOM - ((HEIGHT - TOP - BOTTOM) * seconds) / top;
const marks = Array.from({ length: top / 20 + 1 }, (_, i) => i * 20);

/** The rush on a real server, minute by minute. */
export default function NoComeback() {
  return (
    <>
      <p className={styles.chartTitle}>Seconds an agent waits for one step</p>
      <div className={styles.legend}>
        {SERIES.map(({ rule, name, colour }) => (
          <span key={rule} style={{ color: colour }}>
            <span>{name}</span>
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
        className={styles.chart}
        role="img"
        aria-label="Measured on a real server. With an open door, a step takes longer and longer during the rush, and goes on climbing after it. With a line at the entrance it stays flat near the bottom."
      >
        <rect
          x={xOf(RUSH.start)}
          y={TOP}
          width={xOf(RUSH.end) - xOf(RUSH.start)}
          height={yOf(0) - TOP}
          fill="var(--surface)"
        />
        <text x={xOf(RUSH.start)} y={TOP - 10}>
          The rush
        </text>
        {marks.map((seconds) => (
          <g key={seconds}>
            <line
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={yOf(seconds)}
              y2={yOf(seconds)}
              stroke="var(--line)"
              strokeOpacity={seconds === 0 ? 1 : 0.4}
            />
            <text x={LEFT - 8} y={yOf(seconds) + 5} textAnchor="end">
              {seconds}
            </text>
          </g>
        ))}
        {[0, 5, 10, 15].map((minute) => (
          <text
            key={minute}
            x={xOf(minute)}
            y={HEIGHT - BOTTOM + 24}
            textAnchor="middle"
          >
            {minute}
          </text>
        ))}
        <text x={xOf(length / 2)} y={HEIGHT - 2} textAnchor="middle">
          Minutes
        </text>
        {SERIES.map(({ rule, colour, points }) => (
          <polyline
            key={rule}
            points={points
              .map(
                ({ minute, seconds }) =>
                  `${String(xOf(minute))},${String(yOf(seconds))}`,
              )
              .join(" ")}
            fill="none"
            stroke={colour}
            strokeWidth={3}
            strokeLinejoin="round"
          />
        ))}
      </svg>
      <details className={styles.numbersTable}>
        <summary>The numbers</summary>
        <table>
          <thead>
            <tr>
              <th>Minute</th>
              {SERIES.map(({ rule, name }) => (
                <th key={rule}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length }, (_, minute) => (
              <tr key={minute}>
                <td>{minute + 1}</td>
                {SERIES.map(({ rule, points }) => (
                  <td key={rule}>
                    {points
                      .find((point) => point.minute === minute + 0.5)
                      ?.seconds.toFixed(1)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
