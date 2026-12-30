import { useSyncExternalStore } from "react";
import styles from "./BackToTop.module.css";

const subscribe = (listener: () => void) => {
  window.addEventListener("scroll", listener, { passive: true });
  window.addEventListener("resize", listener);
  return () => {
    window.removeEventListener("scroll", listener);
    window.removeEventListener("resize", listener);
  };
};
const isFarDown = () => window.scrollY > window.innerHeight;

/**
 * A button that follows the reader down a long page, once the top is out of sight.
 * It belongs last in the page, and stops there, so it never covers the footer.
 */
export function BackToTop({ onUse }: { onUse: () => void }) {
  const isShown = useSyncExternalStore(subscribe, isFarDown);
  return (
    <div className={styles.dock}>
      {isShown && (
        <button
          type="button"
          className={styles.button}
          aria-label="Back to the top"
          title="Back to the top"
          onClick={() => {
            const isStill = window.matchMedia(
              "(prefers-reduced-motion: reduce)",
            ).matches;
            window.scrollTo({
              top: 0,
              behavior: isStill ? "instant" : "smooth",
            });
            // The button is about to go, so the keyboard needs somewhere to be.
            onUse();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 20V5M5 12l7-7 7 7" />
          </svg>
        </button>
      )}
    </div>
  );
}
