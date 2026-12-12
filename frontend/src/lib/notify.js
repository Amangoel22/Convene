export function notify(message, error = false) {
  window.dispatchEvent(new CustomEvent("convene:notice", { detail: { message, error } }));
}
