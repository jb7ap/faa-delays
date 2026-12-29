import { lazy, Suspense, useSyncExternalStore } from "react";
import DelaysPage from "./DelaysPage.jsx";

const NetworkPage = lazy(() => import("./NetworkPage.jsx"));

function subscribe(onChange) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export default function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const onNetwork = hash === "#/network";

  return (
    <main>
      <h1>FAA Airport Delays</h1>
      <nav aria-label="Pages">
        <a href="#/" aria-current={onNetwork ? undefined : "page"}>Delays</a>
        <a href="#/network" aria-current={onNetwork ? "page" : undefined}>Route network</a>
      </nav>
      {onNetwork ? (
        <Suspense fallback={<p>Loading…</p>}>
          <NetworkPage />
        </Suspense>
      ) : (
        <DelaysPage />
      )}
    </main>
  );
}
