import styles from "./Figure.module.css";
import { METHODS, runsOf } from "./results";

const PLATES = 16;
const PARTS = [
  { key: "setupMs", title: "Opening 16 plates" },
  { key: "frameMs", title: "Drawing all 16 once" },
] as const;

const rows = METHODS.map((method) => ({
  ...method,
  run: runsOf(method.id).find(({ plates }) => plates === PLATES),
}));
const longest = Math.max(
  ...rows.flatMap(({ run }) => [run?.setupMs ?? 0, run?.frameMs ?? 0]),
);

export default function CostChart() {
  return (
    <div className={styles.shots}>
      {PARTS.map(({ key, title }) => (
        <div key={key}>
          <p>{title}, in milliseconds</p>
          <div className={styles.bars}>
            {rows.map(({ id, name, colour, run }) => {
              const value = run?.[key] ?? 0;
              return (
                <div key={id}>
                  {name}
                  <span>
                    <i
                      style={{
                        // Leaves room for the number after the longest bar.
                        width: `${String((value / longest) * 84)}%`,
                        background: colour,
                      }}
                    />
                    {value.toFixed(1)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
