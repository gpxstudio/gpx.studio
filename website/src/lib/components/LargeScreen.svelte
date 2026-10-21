<script lang="ts">
    import GPXLayers from '$lib/components/map/gpx-layer/GPXLayers.svelte';
    import ElevationProfile from '$lib/components/elevation-profile/ElevationProfile.svelte';
    import FileList from '$lib/components/file-list/FileList.svelte';
    import Explorer from '$lib/components/explorer/Explorer.svelte';
    import GPXStatistics from '$lib/components/GPXStatistics.svelte';
    import Map from '$lib/components/map/Map.svelte';
    import Menu from '$lib/components/Menu.svelte';
    import Toolbar from '$lib/components/toolbar/Toolbar.svelte';
    import StreetViewControl from '$lib/components/map/street-view-control/StreetViewControl.svelte';
    import LayerControl from '$lib/components/map/layer-control/LayerControl.svelte';
    import CoordinatesPopup from '$lib/components/map/CoordinatesPopup.svelte';
    import Resizer from '$lib/components/Resizer.svelte';
    import { Toaster } from '$lib/components/ui/sonner';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { settings } from '$lib/state/settings';
    import {
        hoveredPoint,
        hoveredTrackpoint,
        slicedStatistics,
    } from '$lib/state/selection-statistics';
    import { engine } from '$lib/engine';

    const workspace = engine.workspace;

    const {
        treeFileView,
        elevationProfile,
        bottomPanelSize,
        rightPanelSize,
        explorerPanelSize,
        additionalDatasets,
        elevationFill,
    } = settings;

    let bottomPanelWidth: number | undefined = $state();
    // the file list and the explorer share the right panel, half of it each until it is resized
    let rightPanelHeight = $state(0);
    let explorerHeight = $derived(
        $treeFileView
            ? Math.min(
                  Math.max($explorerPanelSize > 0 ? $explorerPanelSize : rightPanelHeight / 2, 60),
                  Math.max(rightPanelHeight - 80, 60)
              )
            : rightPanelHeight
    );
    let bottomPanelOrientation = $derived(
        bottomPanelWidth && bottomPanelWidth >= 540 && $elevationProfile ? 'horizontal' : 'vertical'
    );
</script>

<div class="fixed flex flex-row w-dvw h-dvh">
    <div class="flex flex-col grow h-full min-w-0">
        <div class="grow relative">
            <Menu />
            <div
                class="absolute top-0 bottom-0 left-0 z-20 flex flex-col justify-center pointer-events-none"
            >
                <Toolbar />
            </div>
            <Map class="h-full {$treeFileView ? '' : 'horizontal'}" />
            <StreetViewControl />
            <LayerControl />
            <GPXLayers />
            <CoordinatesPopup />
            <Toaster richColors />
            {#if !$treeFileView}
                <div class="h-10 w-full pointer-events-none absolute bottom-0 left-0 z-30">
                    <FileList orientation="horizontal" />
                </div>
            {/if}
        </div>
        {#if $elevationProfile}
            <Resizer
                orientation="row"
                bind:after={$bottomPanelSize}
                minAfter={100}
                maxAfter={300}
            />
        {/if}
        <div
            bind:offsetWidth={bottomPanelWidth}
            class="flex {bottomPanelOrientation == 'vertical'
                ? 'flex-col'
                : 'flex-row py-2'} gap-1 px-4"
            style={$elevationProfile ? `height: ${$bottomPanelSize}px` : ''}
        >
            <GPXStatistics
                statistics={engine.statistics}
                {slicedStatistics}
                orientation={bottomPanelOrientation == 'horizontal' ? 'vertical' : 'horizontal'}
            />
            {#if $elevationProfile}
                <ElevationProfile
                    statistics={engine.statistics}
                    {slicedStatistics}
                    {hoveredPoint}
                    {hoveredTrackpoint}
                    {additionalDatasets}
                    {elevationFill}
                />
            {/if}
        </div>
    </div>
    {#if $treeFileView || $workspace?.folder}
        <Resizer orientation="col" bind:after={$rightPanelSize} minAfter={100} maxAfter={400} />
        <div
            bind:clientHeight={rightPanelHeight}
            class="flex flex-col h-full min-h-0 shrink-0"
            style="width: {$rightPanelSize}px"
        >
            {#if $treeFileView}
                {#if $workspace}
                    <div class="px-2 py-1 text-sm font-semibold shrink-0">
                        {i18n._('menu.workspace')}
                    </div>
                {/if}
                <!-- a row, as the file list was: its scroll area is as high as this, whatever its content -->
                <div class="grow min-h-0 flex flex-row">
                    <FileList
                        orientation="vertical"
                        recursive={true}
                        style="width: {$rightPanelSize}px"
                    />
                </div>
            {/if}
            <!-- the open folder (the desktop app) under the files that are open -->
            {#if $workspace?.folder}
                {#if $treeFileView}
                    <Resizer
                        orientation="row"
                        bind:after={() => explorerHeight, (height) => ($explorerPanelSize = height)}
                        minAfter={60}
                        maxAfter={Math.max(rightPanelHeight - 80, 60)}
                    />
                {/if}
                <div class="flex flex-col min-h-0 shrink-0" style="height: {explorerHeight}px">
                    <Explorer />
                </div>
            {/if}
        </div>
    {/if}
</div>
