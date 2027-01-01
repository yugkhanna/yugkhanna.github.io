import { type FormEvent, useState } from "react";
import { MAX_QUESTION_LENGTH, type PostSummary } from "../lib/api";
import styles from "./AskForm.module.css";
import { Button } from "./Button";

interface Props {
  /** The question that is being answered. */
  question: string;
  /** What someone asked. Empty while the page answers a suggestion by itself. */
  asked: string;
  suggestions: NonNullable<PostSummary["suggestion"]>[];
  onAsk: (question: string) => void;
}

export function AskForm({ question, asked, suggestions, onAsk }: Props) {
  const [text, setText] = useState(asked);
  const [lastAsked, setLastAsked] = useState(asked);
  // Links, suggestions, agents and the Back button ask too, so the box shows their question.
  if (asked !== lastAsked) {
    setLastAsked(asked);
    setText(asked);
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (text.trim()) onAsk(text.trim());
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
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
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
