import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Erst true, wenn das JavaScript der Seite wirklich läuft. */
export const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
