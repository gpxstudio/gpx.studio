<script lang="ts" module>
    enum MergeType {
        TRACES = 'traces',
        CONTENTS = 'contents',
    }
</script>

<script lang="ts">
    import Help from '$lib/components/Help.svelte';
    import { Button } from '$lib/components/ui/button';
    import { Label } from '$lib/components/ui/label/index.js';
    import { Checkbox } from '$lib/components/ui/checkbox';
    import * as RadioGroup from '$lib/components/ui/radio-group';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { Group } from '@lucide/svelte';
    import { getURLForLanguage } from '$lib/utils';
    import Shortcut from '$lib/components/Shortcut.svelte';
    import { onDestroy } from 'svelte';
    import { get } from 'svelte/store';
    import { engine } from '$lib/engine';
    import MergeFileList from '$lib/components/mobile/MergeFileList.svelte';
    import { mergeStep } from '$lib/components/mobile/merge';

    let props: {
        class?: string;
        /**
         * small screens: the files to merge are chosen first, in a list, then the options; leaving
         * the tool selects the first file of the list, the one the others are merged into
         */
        mobile?: boolean;
    } = $props();

    const selection = engine.selection;
    const statistics = engine.statistics;

    // the number of segments of the selection that have trackpoints
    const request = engine.requestStatistics();
    request.set(['anchors']);
    onDestroy(() => request.release());
    let segmentCount = $derived($statistics.anchors?.segmentStarts.length ?? 0);

    // several files, routes, tracks or segments, or a single file or track with several segments
    let canMergeTraces = $derived.by(() => {
        switch ($selection.type) {
            case 'file':
                return $selection.fileIds.length > 1 || segmentCount > 1;
            case 'route':
                return $selection.routeIds.length > 1;
            case 'track':
                return $selection.trackIds.length > 1 || segmentCount > 1;
            case 'segment':
                return $selection.segmentIds.length > 1;
            default:
                return false;
        }
    });

    // several files or tracks, that can be put together (a route has a single segment: routes
    // cannot)
    let canMergeContents = $derived(
        ($selection.type === 'file' && $selection.fileIds.length > 1) ||
            ($selection.type === 'track' && $selection.trackIds.length > 1)
    );

    // small screens: the tool opens on the files, and leaving it selects the first one
    $mergeStep = 'files';
    onDestroy(() => {
        $mergeStep = 'files';
        const current = get(selection);
        if (props.mobile && current.type === 'file') {
            const first = get(engine.order).find((id) => current.fileIds.includes(id));
            if (first !== undefined) {
                engine.select([first]);
            }
        }
    });

    // the options are for several files: with fewer (once merged, or undone), back to the files
    $effect(() => {
        if (props.mobile && $selection.type === 'file' && $selection.fileIds.length < 2) {
            $mergeStep = 'files';
        }
    });

    let hasTimes = $derived(($statistics.global.totalTime ?? 0) > 0);
    let removeGaps = $state(false);
    let mergeType = $state(MergeType.TRACES);
</script>

{#if props.mobile && $mergeStep === 'files'}
    <div class="w-full max-w-80 {props.class ?? ''}">
        <MergeFileList />
    </div>
{:else}
    <div class="flex flex-col gap-3 w-full max-w-80 {props.class ?? ''}">
        <RadioGroup.Root bind:value={mergeType}>
            <Label class="flex flex-row items-center gap-1.5 leading-5">
                <RadioGroup.Item value={MergeType.TRACES} />
                {i18n._('toolbar.merge.merge_traces')}
            </Label>
            <Label class="flex flex-row items-center gap-1.5 leading-5">
                <RadioGroup.Item value={MergeType.CONTENTS} />
                {i18n._('toolbar.merge.merge_contents')}
            </Label>
        </RadioGroup.Root>
        {#if mergeType === MergeType.TRACES && hasTimes}
            <div class="flex flex-row items-center gap-1.5">
                <Checkbox id="remove-gaps" bind:checked={removeGaps} />
                <Label for="remove-gaps">{i18n._('toolbar.merge.remove_gaps')}</Label>
            </div>
        {/if}
        <Button
            variant="outline"
            class="whitespace-normal h-fit min-h-8 py-1"
            disabled={(mergeType === MergeType.TRACES && !canMergeTraces) ||
                (mergeType === MergeType.CONTENTS && !canMergeContents)}
            onclick={() => {
                engine.merge(
                    mergeType === MergeType.TRACES ? 'connect' : 'group',
                    mergeType === MergeType.TRACES && hasTimes && removeGaps
                );
            }}
        >
            <Group size="16" class="shrink-0" />
            {i18n._('toolbar.merge.merge_selection')}
        </Button>
        <Help link={getURLForLanguage(i18n.lang, '/help/toolbar/merge')}>
            {#if mergeType === MergeType.TRACES && canMergeTraces}
                {i18n._('toolbar.merge.help_merge_traces')}
            {:else if mergeType === MergeType.TRACES && !canMergeTraces}
                {i18n._('toolbar.merge.help_cannot_merge_traces')}
                {#if !props.mobile}
                    {i18n._('toolbar.merge.selection_tip').split('{KEYBOARD_SHORTCUT}')[0]}
                    <Shortcut ctrl={true} click={true} class="border" />
                    {i18n._('toolbar.merge.selection_tip').split('{KEYBOARD_SHORTCUT}')[1]}
                {/if}
            {:else if mergeType === MergeType.CONTENTS && canMergeContents}
                {i18n._('toolbar.merge.help_merge_contents')}
            {:else if mergeType === MergeType.CONTENTS && !canMergeContents}
                {i18n._('toolbar.merge.help_cannot_merge_contents')}
                {#if !props.mobile}
                    {i18n._('toolbar.merge.selection_tip').split('{KEYBOARD_SHORTCUT}')[0]}
                    <Shortcut ctrl={true} click={true} class="border" />
                    {i18n._('toolbar.merge.selection_tip').split('{KEYBOARD_SHORTCUT}')[1]}
                {/if}
            {/if}
        </Help>
    </div>
{/if}
