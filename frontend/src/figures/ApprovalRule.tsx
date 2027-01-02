import { Checklist } from "./Checklist";

const QUESTIONS = [
  {
    ask: "Can we record it?",
    no: "It doesn't run where there are secrets.",
    yes: "Read its list once, then keep it in the repository.",
  },
  {
    ask: "Does the update reach for anything new?",
    no: "It goes in. Nobody is asked.",
    yes: "One person reads the new line, and says yes or no.",
  },
  {
    ask: "Did the words the model reads change?",
    no: "Nothing to do.",
    yes: "Read those words. No box can judge them for you.",
  },
  {
    ask: "Is it holding secrets, and talking to a service?",
    no: "The list is enough.",
    yes: "Give it a key that can do little. The list won't see that road.",
  },
];

export default function ApprovalRule() {
  return <Checklist questions={QUESTIONS} />;
}
