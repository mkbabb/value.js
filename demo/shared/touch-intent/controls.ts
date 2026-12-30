/**
 * The touch grammar for the gradient stop rail (DESIGN.md law S-8): one
 * delegated install per app root (`demo/app/main.ts`, `demo/app/embed/main.ts`).
 * The colocated sheet gives the rail `touch-action: pan-y`. Glass's Slider
 * waits for a touch's direction itself (glass 11.2.0), so no slider is here;
 * the colour field has its own install (SpectrumCanvas).
 */
import "./controls.css";
import { attachTouchIntent } from "./touchIntent";

/** The controls the app root serves. */
export const TOUCH_INTENT_CONTROLS = ".gradient-rail";

/** Install the lock for the app's rails on `root`. Returns the cleanup. */
export function installControlTouchIntent(root: Document): () => void {
    return attachTouchIntent(root, { match: TOUCH_INTENT_CONTROLS });
}
