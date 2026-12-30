import type { Topic } from "./api";

/** In the order the themes list their colours. */
export const TOPICS: { id: Topic; label: string }[] = [
  { id: "agents", label: "Agents" },
  { id: "models", label: "AI models" },
  { id: "software", label: "Software" },
];

export const topicIndex = (topic: Topic) =>
  TOPICS.findIndex(({ id }) => id === topic);

export const topicLabel = (topic: Topic) =>
  TOPICS[topicIndex(topic)]?.label ?? topic;

export const topicColour = (topic: Topic) =>
  `var(--topic-${String(topicIndex(topic))})`;
