// Which companion the row is ordered for (shell.css, "one track: the routed
// subject comes first").
//
// The two regions of a page change can commit apart: the picker is always
// loaded, a companion may still be on its way. Read off the panes on screen
// alone, Gradient -> Home stood for that while as "the picker, beside
// something other than About", which is Palettes' order: the picker went 352 px
// down, under the card that was leaving, and came back up when About arrived.
//
// A stage that commits brings its route's order with it; a companion that
// commits brings its own. Between the two nothing moves.
import { ref, watch, type Ref } from "vue";

export function useRowCompanion(
    /** The panes on screen, as the slots report them. */
    shown: () => { readonly stage?: string | undefined; readonly inspector?: string | undefined },
    /** The companion of the route. */
    routed: () => string | undefined,
): Readonly<Ref<string | undefined>> {
    const companion = ref(routed());
    // Sync: the order lands in the commit's own frame, with the pane.
    watch(() => shown().stage, () => (companion.value = routed()), { flush: "sync" });
    watch(() => shown().inspector, (pane) => (companion.value = pane ?? routed()), { flush: "sync" });
    return companion;
}
