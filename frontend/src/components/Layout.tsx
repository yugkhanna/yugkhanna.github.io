import { NavLink, Outlet } from "react-router";

export function Layout() {
  return (
    <>
      <header>
        <nav aria-label="Main">
          <NavLink to="/">Home</NavLink> <NavLink to="/work">Work</NavLink>{" "}
          <NavLink to="/blog">Blog</NavLink>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
