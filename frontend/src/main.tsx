import "@fontsource-variable/host-grotesk";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import "./index.css";
import { startTheme } from "./theme/useTheme";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");

startTheme();
createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
