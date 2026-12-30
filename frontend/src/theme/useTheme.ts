import { useSyncExternalStore } from "react";
import { loadSetting, saveSetting } from "../lib/storage";
import { stage } from "../stack/stage";
import { type Theme, themes } from "./themes";

const KEY = "theme";
const listeners = new Set<() => void>();
let current: Theme = themes[0];

function apply(theme: Theme) {
  current = theme;
  const { style } = document.documentElement;
  style.setProperty("--background", theme.background);
  style.setProperty("--ink", theme.ink);
  style.setProperty("--muted", theme.muted);
  style.setProperty("--line", theme.line);
  style.setProperty("--surface", theme.surface);
  theme.hot.forEach((colour, index) => {
    style.setProperty(`--topic-${String(index)}`, colour);
  });
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme.background);
  stage.setTheme(theme);
  for (const listener of listeners) listener();
}

/** Applies the visitor's saved theme, or Harbour. Call once before the first render. */
export function startTheme() {
  const saved = loadSetting(KEY);
  apply(themes.find(({ id }) => id === saved) ?? themes[0]);
}

export function setTheme(theme: Theme) {
  saveSetting(KEY, theme.id);
  apply(theme);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useTheme = () => useSyncExternalStore(subscribe, () => current);
