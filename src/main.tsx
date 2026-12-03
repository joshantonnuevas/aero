import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles/index.css";
import { isTauri } from "./lib/ipc";

// Browser preview only: expose stores for automated UI checks.
if (!isTauri) {
  void Promise.all([import("./stores/player"), import("./engine/AudioEngine"), import("./stores/settings")]).then(([p, e, s]) => {
    (window as unknown as Record<string, unknown>).__aero = { usePlayer: p.usePlayer, engine: e.engine, useSettings: s.useSettings };
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
