import type { ComponentProps } from "react";
import styles from "./Button.module.css";

/** An outlined button. Give it aria-pressed when it is one of several choices. */
export function Button({ className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={`${styles.button} ${className}`}
      {...props}
    />
  );
}
