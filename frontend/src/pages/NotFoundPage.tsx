import { Link } from "react-router";
import styles from "./NotFoundPage.module.css";

export function NotFoundPage() {
  return (
    <div className={`wrap ${styles.page}`}>
      <title>Page not found | Yug Khanna</title>
      <h1 className="display">
        Nothing at <br />
        this depth
      </h1>
      <p>
        There is no page at this address. <Link to="/blog">See the blog</Link>{" "}
        or <Link to="/">go home</Link>.
      </p>
    </div>
  );
}
