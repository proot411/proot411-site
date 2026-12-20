import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { PRERENDER_ROUTES, normalizePath } from "./lib/seo";
import "./index.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("#root is missing from index.html");
}

/**
 * Every route in PRERENDER_ROUTES was rendered to static HTML at build time,
 * so there is real markup to adopt — `hydrateRoot` reuses it, with no flash of
 * empty content and no wasted download.
 *
 * Anything else (an unknown slug) was served the home page's HTML by the SPA
 * fallback, which is the *wrong* tree for the NotFound screen. Hydrating that
 * would throw React error #418, so those paths discard the markup and render
 * from scratch instead. `vite dev` takes the same path — its shell is empty.
 */
const path = normalizePath(window.location.pathname);
const canHydrate = root.hasChildNodes() && PRERENDER_ROUTES.includes(path);

const app = <React.StrictMode><App /></React.StrictMode>;

if (canHydrate) {
  ReactDOM.hydrateRoot(root, app);
} else {
  root.replaceChildren();
  ReactDOM.createRoot(root).render(app);
}
