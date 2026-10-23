<script lang="ts">
    import ElevationProfile from '$lib/components/elevation-profile/ElevationProfile.svelte';
    import GPXStatistics from '$lib/components/GPXStatistics.svelte';
    import { currentTool, Tool } from '$lib/components/toolbar/tools';
    import ToolPanel from '$lib/components/toolbar/ToolPanel.svelte';
    import CropSlider from '$lib/components/toolbar/tools/scissors/CropSlider.svelte';
    import { mobileToolLayout } from './tool-layout';
    import { settings } from '$lib/state/settings';
    import { hoveredPoint, slicedStatistics } from '$lib/state/selection-statistics';
    import { engine } from '$lib/engine';

    const { elevationProfile, bottomPanelSize, additionalDatasets, elevationFill } = settings;
    const { selection } = engine;

    let layout = $derived($currentTool === null ? null : mobileToolLayout[$currentTool]);
</script>

{#if $selection.type !== 'empty'}
    <div class="shrink-0 w-full bg-background">
        {#if layout === 'replace'}
            <div class="p-4">
                <ToolPanel class="max-w-none" />
            </div>
        {:else}
            <div
                class="flex flex-col gap-1 px-4"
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
            {#if $currentTool === Tool.SCISSORS}
                <CropSlider class="px-4 pb-4" />
            {:else if layout === 'below'}
                <div class="px-4 pb-4">
                    <ToolPanel class="max-w-none" />
                </div>
            {/if}
        {/if}
    </div>
{/if}
