import { Component, type ReactNode, Suspense } from "react";
import styles from "./Figure.module.css";
import { figures } from "./index";

/** Splits a `figure` block into its name and caption. Null when no figure has that name. */
export function parseFigure(source: string) {
  const [name = "", ...caption] = source.trim().split("\n");
  return Object.hasOwn(figures, name)
    ? { name, caption: caption.join(" ").trim() }
    : null;
}

/** Keeps the article readable when one visual can't load or stops working. */
class Fallback extends Component<{ children: ReactNode }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override render() {
    return this.state.hasFailed ? (
      <p>This visual could not load. Reloading the page may help.</p>
    ) : (
      this.props.children
    );
  }
}

/** A visual inside an article, with its caption. */
export function Figure({ name, caption }: { name: string; caption: string }) {
  const Visual = figures[name];
  if (!Visual) return null;
  return (
    <figure className={styles.figure} data-figure={name}>
      <Fallback>
        <Suspense fallback={<div className={styles.loading} />}>
          <Visual />
        </Suspense>
      </Fallback>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
