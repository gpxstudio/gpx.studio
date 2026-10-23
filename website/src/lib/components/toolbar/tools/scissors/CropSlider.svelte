<script lang="ts">
    import { validSelection } from '$lib/components/toolbar/tools/scissors/scissors';
    import { Button } from '$lib/components/ui/button';
    import { Slider } from '$lib/components/ui/slider';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { onDestroy, untrack } from 'svelte';
    import { Crop } from '@lucide/svelte';
    import { slicedStatistics } from '$lib/state/selection-statistics';
    import { engine } from '$lib/engine';

    let props: {
        class?: string;
    } = $props();

    const statistics = engine.statistics;

    // The slider does work for each of its steps every time it changes, which is too slow with
    // the thousands of trackpoints of a long track: it has a limited number of steps, which are
    // spread over the trackpoints.
    const MAX_STEPS = 500;
    let length = $derived($statistics.length);
    let steps = $derived($validSelection ? Math.min(length - 1, MAX_STEPS) : 1);
    let sliderValues = $state([0, 1]);

    /** The index of the trackpoint of a step of the slider. */
    function toIndex(step: number) {
        return steps <= 0 || steps >= length - 1 ? step : Math.round((step * (length - 1)) / steps);
    }

    /** The step of the slider that is the closest to a trackpoint. */
    function toStep(index: number) {
        return steps <= 0 || steps >= length - 1
            ? index
            : Math.round((index * steps) / (length - 1));
    }

    // The slices are computed asynchronously: only the last one asked for is highlighted.
    let sliceRequest = 0;

    /** The user moved the slider: the part of the selection between its bounds is highlighted. */
    function updateSlicedStatistics([startStep, endStep]: number[]) {
        const request = ++sliceRequest;
        if ($validSelection && (startStep !== 0 || endStep !== steps)) {
            const [start, end] = [toIndex(startStep), toIndex(endStep)];
            $statistics.slice(start, end).then((global) => {
                // the slider may have moved since
                if (request === sliceRequest && $validSelection) {
                    slicedStatistics.set(global && { global, start, end });
                }
            });
        } else {
            slicedStatistics.set(undefined);
        }
    }

    // The slider follows the highlighted part, which can also be chosen on the elevation profile or
    // reset (when the selection changes): it covers the whole selection when there is none.
    // It only goes this way, the slider tells about its own changes (`onValueChange`).
    $effect(() => {
        const sliced = $slicedStatistics;
        const max = steps;
        untrack(() => {
            const bounds = sliced ? [toStep(sliced.start), toStep(sliced.end)] : [0, max];
            if (sliderValues[0] !== bounds[0] || sliderValues[1] !== bounds[1]) {
                sliderValues = bounds;
            }
        });
    });

    async function crop() {
        if (!$slicedStatistics) {
            return;
        }
        const { start, end } = $slicedStatistics;
        if (await engine.crop(start, end)) {
            // The selection is now the cropped part: the slider covers all of it again. The slider
            // reports the clamping of its bounds to the shorter selection as a change, whose slice
            // must not highlight anything.
            sliceRequest++;
            slicedStatistics.set(undefined);
            sliderValues = [0, steps];
        }
    }

    onDestroy(() => {
        slicedStatistics.set(undefined);
    });
</script>

<div class="flex flex-col gap-3 {props.class ?? ''}">
    <div class="p-2">
        <Slider
            bind:value={sliderValues}
            onValueChange={updateSlicedStatistics}
            max={steps}
            step={1}
            type="multiple"
            disabled={!$validSelection}
        />
    </div>
    <Button variant="outline" disabled={!$validSelection || !$slicedStatistics} onclick={crop}>
        <Crop size="16" />{i18n._('toolbar.scissors.crop')}
    </Button>
</div>
