import { Suspense, useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { type Profile, fetchProfile } from "../lib/api";
import { type FetchState, useFetch } from "../lib/useFetch";
import { stage } from "../stack/stage";
import { useMotion } from "../stack/useMotion";
import { Button } from "./Button";
import { ErrorBoundary } from "./ErrorBoundary";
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
          <ThemePicker />
          <nav aria-label="Main" className={styles.links}>
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/blog">Blog</NavLink>
            <NavLink to="/consulting">Consulting</NavLink>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={styles.main}>
        {/* A page can fail to load after a new version of the site replaced its files. */}
        <ErrorBoundary key={pathname} fallback={<PageError />}>
          <Suspense fallback={<p className="wrap">Loading…</p>}>
            <Outlet context={profile} />
          </Suspense>
        </ErrorBoundary>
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

function PageError() {
  return (
    <div className="wrap" role="alert">
      <p>This page could not load.</p>
      <Button
        onClick={() => {
          window.location.reload();
        }}
      >
        Reload the page
      </Button>
    </div>
  );
}
