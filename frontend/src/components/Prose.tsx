import { type ReactNode, isValidElement } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Figure, parseFigure } from "../figures/Figure";
import styles from "./Prose.module.css";

/** A fenced block, which is either code or the name and caption of a visual. */
function Block({ children }: { children?: ReactNode }) {
  if (
    isValidElement<{ className?: string; children?: ReactNode }>(children) &&
    children.props.className === "language-figure"
  ) {
    const figure = parseFigure(String(children.props.children));
    if (figure) return <Figure {...figure} />;
  }
  // Wide code scrolls sideways, so the keyboard needs to be able to reach it.
  return <pre tabIndex={0}>{children}</pre>;
}

/** A post's Markdown. Raw HTML in it is not rendered. */
export function Prose({ children }: { children: string }) {
  return (
    <div className={styles.prose}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{ pre: ({ children: block }) => <Block>{block}</Block> }}
      >
        {children}
      </Markdown>
    </div>
  );
}
