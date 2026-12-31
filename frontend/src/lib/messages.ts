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

/** A link that opens the visitor's email app with the message filled in. */
export const mailtoWith = (email: string, message: string) =>
  `mailto:${email}?subject=${encodeURIComponent("Hello from your website")}&body=${encodeURIComponent(message.trim())}`;
