<script lang="ts">
/** A single slider definition inside a section. `key` may be a dot-path
 *  (e.g. `geometry.bodyRadius`) addressing a nested config atom. */
export interface SliderDef {
    key: string;
    label: string;
    min: number;
    max: number;
    step: number;
}
</script>

<script setup lang="ts">
/**
 * One row of ConfigSliderPane: a name, a live value and a slider over one
 * number of the config. The row reads its own number, so a drag re-renders the
 * row under the hand and no other. The rows were the pane's own template
 * before, and one changed number patched every slider in it (31 on Blob).
 *
 * Dot-path access lets one row drive both a flat config and a nested-atom one
 * (the blob's `geometry.bodyRadius`).
 */
import { computed } from "vue";
import { Slider } from "@mkbabb/glass-ui/slider";
import { ConfiguratorRow } from "@mkbabb/glass-ui/configurator";
import { formatFixed } from "../color-session/channel-decimals";

const { config, def } = defineProps<{
    /** The reactive config object. */
    config: Record<string, unknown>;
    def: SliderDef;
}>();

const segments = computed(() => def.key.split("."));

const value = computed<number>(() => {
    let cur: unknown = config;
    for (const seg of segments.value) cur = (cur as Record<string, unknown> | undefined)?.[seg];
    return cur as number;
});
const model = computed(() => [value.value]);

function update(next: number[] | undefined) {
    if (!next) return;
    let atom = config;
    for (const seg of segments.value.slice(0, -1)) atom = atom[seg] as Record<string, unknown>;
    atom[segments.value.at(-1)!] = next[0]!;
}

/** A knob reads at its own step's precision, trailing zeros dropped. */
const readout = computed(() => {
    const { step } = def;
    const decimals = Number.isInteger(step) ? 0 : (String(step).split(".")[1]?.length ?? 0);
    return formatFixed(value.value, decimals);
});
</script>

<template>
    <!-- ONE label per row (ConfiguratorRow's `label`), with the live readout
         paired to it via the row's `name` slot (glass's ConfiguratorRow label
         API, L14). The slot carries only the Slider (W6-6). `gap-1`, the Tools
         rows' label-to-band gap (V9C-02), so a console row and a workbench row
         share the scalar row's one rhythm. The slider is glass's `sm` rung in
         its default range variant (V1-05, V1C-06): the filled length is the
         value. -->
    <ConfiguratorRow :label="def.label" :name="readout" class="gap-1 py-1">
        <Slider
            :aria-label="def.label"
            size="sm"
            :model-value="model"
            :min="def.min"
            :max="def.max"
            :step="def.step"
            @update:model-value="update"
        />
    </ConfiguratorRow>
</template>
