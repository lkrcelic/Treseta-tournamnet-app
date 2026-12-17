import {useEffect, useRef} from "react";
import {overlayHistory} from "@/app/_lib/overlayHistory";
import {cancelPop} from "@/app/_lib/navStack";

// a Back that only closed an overlay stays on this page: the page stack (navStack) must not count it as a step back
function afterPop(closed: boolean) {
  if (closed) queueMicrotask(() => cancelPop(window.location.pathname));
}

// The phone's Back closes this sheet or full-screen dialog while it is open (calls onClose), and only it; while busy
// (saving) Back leaves it open. How the history entries work: _lib/overlayHistory.ts.
export function useBackToClose(open: boolean, onClose: () => void, busy = false) {
  const latest = useRef({onClose, busy});
  latest.current = {onClose, busy};
  useEffect(() => {
    if (!open) return;
    const history = overlayHistory(afterPop);
    const handle = history.opened(
      () => latest.current.onClose(),
      () => latest.current.busy
    );
    return () => history.closed(handle);
  }, [open]);
}

// Listens to Back from the page's first load, before any overlay opens: a Back that lands under an overlay's spent
// entry, maybe one from before a full page load such as Prijava's, still goes back past it (issue 142). Mounted once.
export function useOverlayHistory() {
  useEffect(() => {
    overlayHistory(afterPop);
  }, []);
}
