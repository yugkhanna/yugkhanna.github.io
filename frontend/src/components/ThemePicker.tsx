import { swatch, themes } from "../theme/themes";
import { setTheme, useTheme } from "../theme/useTheme";
import styles from "./ThemePicker.module.css";

/** A row of colour themes. `compact` shrinks it to one "next" button on phones. */
export function ThemePicker({ compact }: { compact: boolean }) {
  const current = useTheme();
  const index = themes.findIndex(({ id }) => id === current.id);
  const next = themes[(index + 1) % themes.length] ?? themes[0];

  return (
    <>
      <div
        role="group"
        aria-label="Colours"
        className={compact ? `${styles.row} ${styles.wideOnly}` : styles.row}
      >
        {themes.map((theme) => (
          <button
            key={theme.id}
            type="button"
            className={styles.swatch}
            aria-label={`${theme.id} colours`}
            title={theme.id}
            aria-pressed={theme.id === current.id}
            onClick={() => {
              setTheme(theme);
            }}
          >
            <span style={{ background: swatch(theme) }} />
          </button>
        ))}
      </div>
      {compact && (
        <button
          type="button"
          className={`${styles.swatch} ${styles.phoneOnly}`}
          aria-label={`Change colours to ${next.id}`}
          onClick={() => {
            setTheme(next);
          }}
        >
          <span style={{ background: swatch(current) }} />
        </button>
      )}
    </>
  );
}
