import React from "react";
import ReactDOM from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import AppRouter from "./AppRouter.jsx";
import ErrorBoundary from "./components/ErrorBoundary.tsx";
import CleanupFailureToastListener from "./components/CleanupFailureToastListener.tsx";
import TinfoilModelSwitchToastListener from "./components/TinfoilModelSwitchToastListener.tsx";
import { ToastProvider } from "./components/ui/Toast.tsx";
import { SettingsProvider } from "./hooks/useSettings";

import i18n from "./i18n";
import "./index.css";

// Dev-only: allow the renderer to load in a plain browser (no Electron preload)
// so UI work can be previewed at the Vite URL. Every API becomes a no-op whose
// return value is both callable (unsubscribe pattern) and thenable (IPC pattern).
if (import.meta.env.DEV && !window.electronAPI) {
  const hybrid = () => hybrid;
  // Resolve with an empty array: property reads give undefined, .map/.filter
  // work, and Object.keys enumerates nothing — safe for most IPC consumers.
  hybrid.then = (resolve) => {
    resolve?.([]);
    return hybrid;
  };
  hybrid.catch = () => hybrid;
  hybrid.finally = (cb) => {
    cb?.();
    return hybrid;
  };
  // Calls whose truthy result would open UI (tokens) or that must be strings
  // (hotkeys) resolve with "" — falsy, and string methods work on it.
  const falsyHybrid = () => falsyHybrid;
  falsyHybrid.then = (resolve) => {
    resolve?.("");
    return falsyHybrid;
  };
  falsyHybrid.catch = () => falsyHybrid;
  falsyHybrid.finally = (cb) => {
    cb?.();
    return falsyHybrid;
  };
  // Demo history rows so the Home list renders with content while styling.
  const demoRow = (id, minsAgo, text) => {
    const d = new Date(Date.now() - minsAgo * 60000);
    const iso = d.toISOString().slice(0, 19).replace("T", " ");
    return {
      id,
      text,
      raw_text: text,
      timestamp: iso,
      created_at: iso,
      has_audio: 0,
      audio_duration_ms: null,
      provider: "local",
      model: "parakeet",
      status: "completed",
      error_message: null,
      error_code: null,
      client_transcription_id: `demo-${id}`,
    };
  };
  const demoTranscriptions = Promise.resolve([
    demoRow(1, 4, "Yo, testing one two three, this is the new look."),
    demoRow(2, 38, "Draft a follow-up for the coaching call and pin the action items."),
    demoRow(3, 60 * 26, "Testing, testing, one, two, three. When will we get the update?"),
    demoRow(4, 60 * 27, "One, DaVinci Resolve Studio. Two, a Claude Code subscription."),
    demoRow(5, 60 * 28, "Yeah."),
  ]);
  window.electronAPI = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (String(prop) === "getTranscriptions") return () => demoTranscriptions;
        return /token|hotkey|key$/i.test(String(prop)) ? () => falsyHybrid : () => hybrid;
      },
    }
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <I18nextProvider i18n={i18n}>
        <SettingsProvider>
          <ToastProvider>
            <TinfoilModelSwitchToastListener />
            <CleanupFailureToastListener />
            <AppRouter />
          </ToastProvider>
        </SettingsProvider>
      </I18nextProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

if (import.meta.hot) {
  import.meta.hot.accept();
}
