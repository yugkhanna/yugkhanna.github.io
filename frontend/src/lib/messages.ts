import { post } from "./api";

/** The longest message the API accepts. */
export const MAX_MESSAGE_LENGTH = 2000;

export interface VisitorMessage {
  message: string;
  email: string;
  name: string;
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
  const full = `${empty}&body=${encodeURIComponent(message.trim())}`;
  const fits = full.length <= MAX_LINK_LENGTH;
  return { href: fits ? full : empty, fits };
}
