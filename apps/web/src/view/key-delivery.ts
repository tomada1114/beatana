/**
 * Returns a check that is `true` the first time it is given an event object and
 * `false` every time after, so a listener handles each DOM key event once.
 *
 * Phaser's KeyboardPlugin walks the whole frame's key queue each time a new DOM
 * key event arrives, so an event earlier in that frame reaches a listener again.
 * Its own duplicate check compares an event with the one before it only; the
 * replayed events are the same objects, so identity tells them apart where a
 * timestamp or key comparison would not.
 */
export function createFirstDelivery(): (event: object) => boolean {
  const seen = new WeakSet<object>();
  return (event) => {
    if (seen.has(event)) return false;
    seen.add(event);
    return true;
  };
}
