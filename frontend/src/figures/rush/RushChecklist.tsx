import { Checklist } from "../Checklist";

const QUESTIONS = [
  {
    ask: "Do we know how many agents fit?",
    no: "Measure it. Add agents until saved work starts to be dropped.",
    yes: "Make that the number of places, with some to spare.",
  },
  {
    ask: "Is there a line in front of the server?",
    no: "A rush can end and leave the server down.",
    yes: "Show people their place in it. A wait you can see is a wait you can plan.",
  },
  {
    ask: "Does holding a place cost anything?",
    no: "The team that never leaves wins, and the others will learn from it.",
    yes: "Write the price down, and publish who used what.",
  },
  {
    ask: "Can a team sign in twice?",
    no: "The rule holds.",
    yes: "No rule will. Tie the name to whoever pays the bill.",
  },
];

export default function RushChecklist() {
  return <Checklist questions={QUESTIONS} />;
}
