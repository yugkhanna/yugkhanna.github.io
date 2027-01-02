import reach from "./Reach.module.css";

interface Question {
  ask: string;
  no: string;
  yes: string;
}

/** Questions in order, each with what to do after a no and after a yes. */
export function Checklist({ questions }: { questions: Question[] }) {
  return (
    <ol className={reach.rule}>
      {questions.map(({ ask, no, yes }, index) => (
        <li key={ask}>
          <strong>
            {index + 1}. {ask}
          </strong>
          <span>
            <b>No</b>
            {no}
          </span>
          <span>
            <b>Yes</b>
            {yes}
          </span>
        </li>
      ))}
    </ol>
  );
}
