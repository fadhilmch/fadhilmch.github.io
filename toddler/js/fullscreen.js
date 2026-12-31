// Full screen for a toddler tool.
//
// The overlay is a fixed layer inside the page, so it works the same whether or
// not the browser grants real full screen. Exit is deliberate: Esc or a click on
// a pointer device, and press-and-hold for two seconds on a touch screen, so a
// child leaning on the screen cannot fall out of the game by accident.

const HOLD_MS = 2000;

export function setupFullScreen({ overlay, openBtn, exitBtn, onOpen, onClose }) {
  if (!overlay) return null;
  const exitLabel = exitBtn ? exitBtn.getAttribute("aria-label") : null;
  let held = null;
  let mouseDown = false;
  let isOpen = false;

  async function open() {
    if (isOpen) return;
    isOpen = true;
    // Put the dialog above the fullscreen document in the browser's top layer.
    const el = document.documentElement;
    if (el.requestFullscreen) await el.requestFullscreen().catch(() => {});
    if (!isOpen) return;
    overlay.showModal();
    document.documentElement.classList.add("fs-locked");
    document.body.classList.add("fs-locked");
    if (onOpen) onOpen();
    if (exitBtn) exitBtn.focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    stop();
    overlay.close();
    document.documentElement.classList.remove("fs-locked");
    document.body.classList.remove("fs-locked");
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    if (onClose) onClose();
    if (openBtn) openBtn.focus({ preventScroll: true });
  }

  if (openBtn) openBtn.addEventListener("click", open);

  function stop() {
    clearTimeout(held);
    held = null;
    exitBtn.classList.remove("is-holding");
    exitBtn.setAttribute("aria-label", exitLabel);
  }

  // The dialog may close before the finger lifts. Suppress the synthetic click
  // so the release cannot activate a link underneath the exit button.
  exitBtn.addEventListener("touchstart", e => e.preventDefault(), { passive: false });
  exitBtn.addEventListener("pointerdown", e => {
    // WebKit can label the click following a touch as a mouse click.
    mouseDown = e.pointerType === "mouse";
    if (mouseDown || held !== null) return;
    exitBtn.classList.add("is-holding");
    // Restart the fill from zero even when a previous press was cancelled mid-way.
    void exitBtn.offsetWidth;
    exitBtn.setAttribute("aria-label", "Keep holding to exit");
    held = window.setTimeout(close, HOLD_MS);
  });
  for (const event of ["pointerup", "pointercancel", "pointerleave"]) {
    exitBtn.addEventListener(event, stop);
  }
  exitBtn.addEventListener("click", e => {
    if (e.detail === 0 || mouseDown) close();
  });
  overlay.addEventListener("cancel", e => {
    e.preventDefault();
    close();
  });
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && isOpen) close();
  });

  return { open, close, get isOpen() { return isOpen; } };
}
