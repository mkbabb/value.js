// The row's seats: the scene's regions, and the seats of regions it has left.
//
// A region's slot owns that region's `<KeepAlive>`, so a slot that unmounts
// takes every cached pane with it. Atmosphere (and each admin console) shows
// the stage alone; entering it threw away the inspector's About, Palettes, Mix
// and Blob, and each was built again from nothing on its next visit. A seat,
// once taken, therefore stays: with no region its slot holds no pane, and the
// pane it held is deactivated into the cache like any other.
import { computed, shallowReactive, watch, type ComputedRef, type Ref } from "vue";
import type { ResolvedRegion } from "./usePaneRouter";
import type { RegionRole } from "./viewSchema";

export interface RegionSeat {
    role: RegionRole;
    /** `null` while the scene has no such region: the seat is out of the row. */
    region: ResolvedRegion | null;
}

export function useRegionSeats(regions: Ref<ResolvedRegion[]>): ComputedRef<RegionSeat[]> {
    const taken = shallowReactive(new Set<RegionRole>());
    watch(
        regions,
        (now) => {
            for (const region of now) taken.add(region.role);
        },
        { immediate: true, flush: "sync" },
    );
    return computed(() => {
        const seated: RegionSeat[] = regions.value.map((region) => ({ role: region.role, region }));
        for (const role of taken)
            if (!seated.some((seat) => seat.role === role)) seated.push({ role, region: null });
        return seated;
    });
}
