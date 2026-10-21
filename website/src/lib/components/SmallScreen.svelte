<script lang="ts">
    import GPXLayers from '$lib/components/map/gpx-layer/GPXLayers.svelte';
    import ElevationProfile from '$lib/components/elevation-profile/ElevationProfile.svelte';
    import FileList from '$lib/components/file-list/FileList.svelte';
    import GPXStatistics from '$lib/components/GPXStatistics.svelte';
    import Map from '$lib/components/map/Map.svelte';
    import Menu from '$lib/components/mobile/Menu.svelte';
    import Toolbar from '$lib/components/toolbar/Toolbar.svelte';
    import StreetViewControl from '$lib/components/map/street-view-control/StreetViewControl.svelte';
    import LayerControl from '$lib/components/map/layer-control/LayerControl.svelte';
    import CoordinatesPopup from '$lib/components/map/CoordinatesPopup.svelte';
    import Resizer from '$lib/components/Resizer.svelte';
    import { Toaster } from '$lib/components/ui/sonner';
    import { settings } from '$lib/state/settings';
    import { hoveredPoint, slicedStatistics } from '$lib/state/selection-statistics';
    import { engine } from '$lib/engine';

    const { elevationProfile, bottomPanelSize, additionalDatasets, elevationFill } = settings;
    const { selection } = engine;
</script>

<div class="fixed w-dvw h-dvh flex flex-col">
    <div class="relative grow min-h-0 w-full">
        <Menu />
        <!-- <div
            class="absolute top-0 bottom-0 left-0 z-20 flex flex-col justify-center pointer-events-none"
        >
            <Toolbar />
        </div> -->
        <Map class="h-full horizontal" />
        <!-- <StreetViewControl /> -->
        <LayerControl />
        <GPXLayers />
        <CoordinatesPopup />
        <Toaster richColors />
        <!-- {#if !$treeFileView}
            <div class="h-10 w-full pointer-events-none absolute bottom-0 left-0 z-30">
                <FileList orientation="horizontal" />
            </div>
        {/if} -->
    </div>
    {#if $selection.type !== 'empty'}
        <div
            class="shrink-0 w-full flex flex-col gap-1 px-4 bg-background"
            style={$elevationProfile ? `height: ${$bottomPanelSize}px` : ''}
        >
            <GPXStatistics
                statistics={engine.statistics}
                {slicedStatistics}
                orientation="horizontal"
            />
            {#if $elevationProfile}
                <ElevationProfile
                    statistics={engine.statistics}
                    {slicedStatistics}
                    {hoveredPoint}
                    {additionalDatasets}
                    {elevationFill}
                />
            {/if}
        </div>
    {/if}
</div>
