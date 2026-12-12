// Hands a scanned barcode from the camera screen back to the screen that opened it.
let handler = null;

/** Register who receives the next scan; returns an unsubscribe function. */
export function onScan(fn) {
  handler = fn;
  return () => {
    if (handler === fn) handler = null;
  };
}

export function emitScan(code) {
  handler?.(code);
}
