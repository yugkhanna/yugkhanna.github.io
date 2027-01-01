import { Suspense } from "react";
import { ErrorBoundary } from "../components/ErrorBoundary";
import styles from "./Figure.module.css";
import { figures } from "./index";

/** Splits a `figure` block into its name and caption. Null when no figure has that name. */
export function parseFigure(source: string) {
  const [name = "", ...caption] = source.trim().split("\n");
  return Object.hasOwn(figures, name)
    ? { name, caption: caption.join(" ").trim() }
    : null;
}

/** A visual inside an article, with its caption. */
export function Figure({ name, caption }: { name: string; caption: string }) {
  const Visual = figures[name];
  if (!Visual) return null;
  return (
    <figure className={styles.figure} data-figure={name}>
      <ErrorBoundary
        fallback={
          <p>This visual could not load. Reloading the page may help.</p>
        }
      >
        <Suspense fallback={<div className={styles.loading} />}>
          <Visual />
        </Suspense>
      </ErrorBoundary>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
