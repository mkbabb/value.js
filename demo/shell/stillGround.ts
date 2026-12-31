/**
 * The animated background rests while cards move (owner, 2026-12-31:
 * "transitions between pages is slow and laggy").
 *
 * The field is drawn on every frame, and every frame of it is blurred again
 * under each glass card and sampled by the dock. Opening the page menu, and
 * the change itself, hold it still; `useAtmosphere` pauses the field while
 * `groundHeld` is true. Glass eases the field to rest and back, so it never
 * stops or jumps.
 */
import { readonly, ref } from "vue";

/** The change and its commit, with room for a slow one. */
const CHANGE_MS = 600;

const held = ref(false);
export const groundHeld = readonly(held);

let until: ReturnType<typeof setTimeout> | undefined;

/** Hold the field for a page change, or (with no end) while a menu is open. */
export function holdGround(ms: number | null = CHANGE_MS): void {
    clearTimeout(until);
    held.value = true;
    if (ms !== null) until = setTimeout(() => (held.value = false), ms);
}
