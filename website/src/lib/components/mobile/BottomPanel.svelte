<script lang="ts">
    import ElevationProfile from '$lib/components/elevation-profile/ElevationProfile.svelte';
    import GPXStatistics from '$lib/components/GPXStatistics.svelte';
    import { currentTool, Tool } from '$lib/components/toolbar/tools';
    import ToolPanel from '$lib/components/toolbar/ToolPanel.svelte';
    import CropSlider from '$lib/components/toolbar/tools/scissors/CropSlider.svelte';
    import { mobileToolLayout } from './tool-layout';
    import { settings } from '$lib/state/settings';
    import {
        hoveredPoint,
        hoveredTrackpoint,
        slicedStatistics,
    } from '$lib/state/selection-statistics';
    import { engine } from '$lib/engine';
    import MetadataForm from '$lib/components/file-list/metadata/MetadataForm.svelte';
    import StyleForm from '$lib/components/file-list/style/StyleForm.svelte';
    import { editMetadata } from '$lib/components/file-list/metadata/utils.svelte';
    import { editStyle } from '$lib/components/file-list/style/utils.svelte';
    import { editTarget } from './edit-target';
    import { untrack } from 'svelte';

    const { elevationProfile, bottomPanelSize, additionalDatasets, elevationFill } = settings;
    const { selection, files } = engine;

    let layout = $derived($currentTool === null ? null : mobileToolLayout[$currentTool]);

    // the metadata and the style are edited in place of the statistics, as the tools of the
    // 'replace' layout
    let editing: 'metadata' | 'style' | null = $derived(
        editMetadata.current ? 'metadata' : editStyle.current ? 'style' : null
    );
    let editedNode = $derived(editing ? editTarget($selection, editing) : null);
    let editedFile = $derived(editedNode ? $files.get(editedNode.fileId) : undefined);

    function closeEditing() {
        editMetadata.current = false;
        editStyle.current = false;
    }

    // the form is for the selection it was opened on
    $effect(() => {
        if ($selection) {
            untrack(closeEditing);
        }
    });

    $effect(() => {
        if (editedNode) {
            const fileId = editedNode.fileId;
            untrack(() => engine.keepPreview([fileId]));
        }
    });
</script>

{#if $selection.type !== 'empty'}
    <div class="shrink-0 w-full bg-background">
        {#if editedNode && $editedFile}
            <div class="p-4">
                {#if editing === 'metadata'}
                    <MetadataForm fileState={$editedFile} node={editedNode} onsave={closeEditing} />
                {:else}
                    <StyleForm fileState={$editedFile} node={editedNode} onsave={closeEditing} />
                {/if}
            </div>
        {:else if layout === 'replace'}
            <div class="p-4">
                <ToolPanel class="max-w-none" mobile={true} />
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
                        {hoveredTrackpoint}
                        {additionalDatasets}
                        {elevationFill}
                    />
                {/if}
            </div>
            {#if $currentTool === Tool.SCISSORS}
                <CropSlider class="px-4 pb-4" />
            {:else if layout === 'below'}
                <div class="px-4 pb-4">
                    <ToolPanel class="max-w-none" mobile={true} />
                </div>
            {/if}
        {/if}
    </div>
{/if}
