import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./Prose.module.css";

/** A post's Markdown. Raw HTML in it is not rendered. */
export function Prose({ children }: { children: string }) {
  return (
    <div className={styles.prose}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Wide code scrolls sideways, so the keyboard needs to be able to reach it.
          pre: ({ children: code }) => <pre tabIndex={0}>{code}</pre>,
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
