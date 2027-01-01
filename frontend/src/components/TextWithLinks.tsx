import { Fragment } from "react";
import { Link } from "react-router";

const LINK = /\[([^[\]]+)\]\((\/(?!\/)[^()[\]\s]*|https:\/\/[^()[\]\s]*)\)/;

/**
 * One paragraph of plain text, where [words](address) becomes a link. The back end's profile.py
 * knows the same links, so that it can tell them from [placeholders].
 */
export function TextWithLinks({ text }: { text: string }) {
  // split() gives text, words, address, text, words, address, and so on.
  const parts = text.split(LINK);
  return parts.map((part, index) => {
    if (index % 3 === 0) return <Fragment key={index}>{part}</Fragment>;
    if (index % 3 === 2) return null;
    const address = parts[index + 1] ?? "";
    return address.startsWith("/") ? (
      <Link key={index} to={address}>
        {part}
      </Link>
    ) : (
      <a key={index} href={address}>
        {part}
      </a>
    );
  });
}
