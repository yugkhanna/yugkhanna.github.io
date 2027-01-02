import styles from "./Rush.module.css";
import { sayTime } from "./results";

export interface Bar {
  name: string;
  value: number;
  kind?: "cheat" | "good";
}

/** Bars of time. Give `longest` when several groups must share a scale. */
export function Bars({
  bars,
  longest = Math.max(...bars.map(({ value }) => value)),
  say = sayTime,
}: {
  bars: Bar[];
  longest?: number;
  say?: (value: number) => string;
}) {
  return (
    <div className={styles.bars}>
      {bars.map(({ name, value, kind }) => (
        <div key={name} className={styles.bar}>
          <span>{name}</span>
          <span>
            <i
              className={kind && styles[kind]}
              // Leaves room for the number after the longest bar.
              style={{
                width: `calc((100% - 6.5em) * ${String(value / Math.max(longest, 1))})`,
              }}
            />
            {say(value)}
          </span>
        </div>
      ))}
    </div>
  );
}
