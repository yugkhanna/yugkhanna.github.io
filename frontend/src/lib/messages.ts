import { post } from "./api";

/** The longest message the API accepts. */
export const MAX_MESSAGE_LENGTH = 2000;

export interface VisitorMessage {
  message: string;
  name: string;
  /** Empty when the visitor doesn't want a reply. */
  email: string;
  /** A trap for bots. People leave it empty. */
  website: string;
}

export async function sendMessage(message: VisitorMessage) {
  await post("/api/messages", message);
}

/** Some email apps ignore longer links, or cut them off. */
const MAX_LINK_LENGTH = 1900;

/** A link that opens the visitor's email app, with the message filled in if it fits. */
export function toMailto(email: string, message: string) {
  const empty = `mailto:${email}?subject=${encodeURIComponent("Hello from your website")}`;
  // Half an emoji, from a cut-off paste, would make encodeURIComponent throw.
  const text = message.trim().replace(/\p{Surrogate}/gu, "\uFFFD");
  const full = `${empty}&body=${encodeURIComponent(text)}`;
  const fits = full.length <= MAX_LINK_LENGTH;
  return { href: fits ? full : empty, fits };
}
