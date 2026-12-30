import { Suspense, useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { type Profile, fetchProfile } from "../lib/api";
import { type FetchState, useFetch } from "../lib/useFetch";
import { stage } from "../stack/stage";
import { useMotion } from "../stack/useMotion";
import styles from "./Layout.module.css";
import { ThemePicker } from "./ThemePicker";

/** What pages get from useOutletContext. */
export type ProfileState = FetchState<Profile>;

export function Layout() {
  const { pathname } = useLocation();
  const profile = useFetch(fetchProfile);
  const isPlaying = useMotion();
  const isHome = pathname === "/";

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={styles.page}>
      <a href="#main" className="visually-hidden">
        Skip to the content
      </a>
      <header className={`wrap ${styles.header}`}>
        {/* The home page already says the name in large type. */}
        {!isHome && (
          <Link to="/" className={styles.brand}>
            Yug Khanna
          </Link>
        )}
        <div className={styles.controls}>
          <ThemePicker compact={!isHome} />
          <nav aria-label="Main" className={styles.links}>
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/work">Work</NavLink>
            <NavLink to="/blog">Blog</NavLink>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={styles.main}>
        <Suspense fallback={<p className="wrap">Loading…</p>}>
          <Outlet context={profile} />
        </Suspense>
      </main>
      <footer className={`wrap ${styles.footer}`}>
        {profile.status === "ready" &&
          profile.data.links.map(({ label, url }) => (
            <a key={label} href={url}>
              {label}
            </a>
          ))}
        <button
          type="button"
          onClick={() => {
            stage.setPlaying(!isPlaying);
          }}
        >
          {isPlaying ? "Pause the motion" : "Play the motion"}
        </button>
      </footer>
    </div>
  );
}
