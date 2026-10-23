<script lang="ts">
    import { map } from '$lib/components/map/map';
    import { onDestroy, onMount } from 'svelte';
    import { SplitControls } from './split-controls';

    // The split markers of the scissors tool, without any UI: they are shown while mounted.

    let splitControls: SplitControls | undefined = undefined;

    onMount(() => {
        if ($map) {
            splitControls = new SplitControls($map, map.layerEventManager!);
        }
    });

    onDestroy(() => {
        splitControls?.destroy();
    });
</script>
