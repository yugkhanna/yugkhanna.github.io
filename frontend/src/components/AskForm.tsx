import type { FormEvent } from "react";
import { MAX_QUESTION_LENGTH, type PostSummary } from "../lib/api";
import styles from "./AskForm.module.css";
import { Button } from "./Button";

interface Props {
  question: string;
  suggestions: NonNullable<PostSummary["suggestion"]>[];
  onAsk: (question: string) => void;
}

export function AskForm({ question, suggestions, onAsk }: Props) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const asked = new FormData(event.currentTarget).get("question");
    if (typeof asked === "string" && asked.trim()) onAsk(asked.trim());
  };

  return (
    <>
      <form onSubmit={submit} role="search">
        <label htmlFor="question" className={styles.label}>
          Ask the stack
        </label>
        <div className={styles.field}>
          <input
            id="question"
            name="question"
            autoComplete="off"
            maxLength={MAX_QUESTION_LENGTH}
            placeholder={suggestions[0]?.question ?? "What do you write about?"}
          />
          <button type="submit">Ask</button>
        </div>
      </form>
      {suggestions.length > 1 && (
        <div className={styles.suggestions}>
          {suggestions.map((suggestion) => (
            <Button
              key={suggestion.label}
              aria-pressed={suggestion.question === question}
              onClick={() => {
                onAsk(suggestion.question);
              }}
            >
              {suggestion.label}
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
