import { useState } from "react";
import styles from "./Figure.module.css";
import { METHODS, runsOf } from "./results";

const WIDTH = 640;
const HEIGHT = 300;
const LEFT = 34;
const RIGHT = 12;
const TOP = 12;
const BOTTOM = 56;
const MOST_PLATES = 32;
const MOST_DARK = 16;

const xOf = (plates: number) =>
  LEFT + ((WIDTH - LEFT - RIGHT) * plates) / MOST_PLATES;
const yOf = (dark: number) =>
  HEIGHT - BOTTOM - ((HEIGHT - TOP - BOTTOM) * dark) / MOST_DARK;

const series = METHODS.filter(({ id }) => id !== "canvas").map((method) => ({
  ...method,
  points: runsOf(method.id).map(({ plates, lost }) => ({
    plates,
    dark: lost.length,
  })),
}));
const counts = series[0]?.points.map(({ plates }) => plates) ?? [];

export default function SurfaceLimitChart() {
  const [hovered, setHovered] = useState<number | null>(null);
  const darkAt = (index: number) =>
    series.map(({ points }) => points[index]?.dark ?? 0);

  return (
    <>
      <p className={styles.chartTitle}>Dark plates, by plates on the page</p>
      <div className={styles.legend}>
        {series.map(({ id, name, colour }) => (
          <span key={id} style={{ color: colour }}>
            <span>{name}</span>
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
        className={styles.chart}
        role="img"
        aria-label="With a surface each, no plates are dark up to 16. Then 1 is dark at 17 plates, 4 at 20, 8 at 24 and 16 at 32. With one shared surface, none are ever dark."
        onPointerLeave={({ pointerType }) => {
          // A finger lifts after every touch, and the reading should stay.
          if (pointerType === "mouse") setHovered(null);
        }}
      >
        {[0, 4, 8, 12, 16].map((dark) => (
          <g key={dark}>
            <line
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={yOf(dark)}
              y2={yOf(dark)}
              stroke="var(--line)"
              strokeOpacity={dark === 0 ? 1 : 0.4}
            />
            <text x={LEFT - 8} y={yOf(dark) + 5} textAnchor="end">
              {dark}
            </text>
          </g>
        ))}
        {[1, 8, 16, 24, 32].map((plates) => (
          <text
            key={plates}
            x={xOf(plates)}
            y={HEIGHT - BOTTOM + 24}
            textAnchor="middle"
          >
            {plates}
          </text>
        ))}
        <text x={xOf(16)} y={HEIGHT - 4} textAnchor="middle">
          Plates on the page
        </text>
        <line
          x1={xOf(16)}
          x2={xOf(16)}
          y1={TOP}
          y2={yOf(0)}
          stroke="var(--ink)"
          strokeDasharray="4 4"
        />
        <text x={xOf(16) - 8} y={TOP + 14} textAnchor="end">
          The limit, 16
        </text>
        {series.map(({ id, colour, points }) => (
          <g key={id}>
            <polyline
              points={points
                .map(
                  ({ plates, dark }) =>
                    `${String(xOf(plates))},${String(yOf(dark))}`,
                )
                .join(" ")}
              fill="none"
              stroke={colour}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
            {points.map(({ plates, dark }) => (
              <circle
                key={plates}
                cx={xOf(plates)}
                cy={yOf(dark)}
                r={5}
                fill={colour}
                stroke="var(--background)"
                strokeWidth={2}
              />
            ))}
          </g>
        ))}
        <text
          x={xOf(32) - 12}
          y={yOf(16) + 5}
          textAnchor="end"
          className={styles.value}
        >
          16 dark
        </text>
        {hovered !== null && (
          <line
            x1={xOf(counts[hovered] ?? 0)}
            x2={xOf(counts[hovered] ?? 0)}
            y1={TOP}
            y2={yOf(0)}
            stroke="var(--ink)"
          />
        )}
        {counts.map((plates, index) => {
          const from = xOf((plates + (counts[index - 1] ?? 0)) / 2);
          const to = xOf((plates + (counts[index + 1] ?? MOST_PLATES)) / 2);
          return (
            <rect
              key={plates}
              x={from}
              y={0}
              width={to - from}
              height={HEIGHT}
              fill="transparent"
              onPointerEnter={() => {
                setHovered(index);
              }}
            />
          );
        })}
      </svg>
      <p>
        {hovered === null
          ? "Point at the chart to read it."
          : `${String(counts[hovered])} plates: ${series
              .map(
                ({ name }, index) =>
                  `${name.toLowerCase()}, ${String(darkAt(hovered)[index])} dark`,
              )
              .join("; ")}.`}
      </p>
      <details className={styles.numbersTable}>
        <summary>All the numbers</summary>
        <table>
          <thead>
            <tr>
              <th>Plates</th>
              {series.map(({ id, name }) => (
                <th key={id}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {counts.map((plates, index) => (
              <tr key={plates}>
                <td>{plates}</td>
                {series.map(({ id }, column) => (
                  <td key={id}>{darkAt(index)[column]} dark</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
