<script lang="ts">
    import MergeFileItem from './MergeFileItem.svelte';
    import { mergeStep } from './merge';
    import { Button } from '$lib/components/ui/button';
    import { ChevronRight } from '@lucide/svelte';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { engine } from '$lib/engine';
    import { dndzone, type DndEvent } from 'svelte-dnd-action';

    // The first page of the merge tool of small screens: the files to merge, the selected ones,
    // listed in the order of the files, which is the order they are merged in. Dragging one moves
    // it among the files, like in the file list, and the files tapped on the map are added at the
    // end (see `addToMerge`). The next page has the options, and the merge.

    const { selection, order } = engine;

    let selectedIds = $derived(
        $selection.type === 'file' ? $order.filter((id) => $selection.fileIds.includes(id)) : []
    );

    // the list, which the drag changes before the files are moved
    let items: { id: string }[] = $derived(selectedIds.map((id) => ({ id })));

    function moveDropped(e: CustomEvent<DndEvent<{ id: string }>>) {
        items = e.detail.items;
        const moved = e.detail.info.id;
        const list = items.map((item) => item.id);
        if (list.join() === selectedIds.join()) {
            return;
        }
        // its place among the other files: before the file that now follows it in the list, or
        // after the one that precedes it
        const others = $order.filter((id) => id !== moved);
        const at = list.indexOf(moved);
        const index =
            at + 1 < list.length ? others.indexOf(list[at + 1]) : others.indexOf(list[at - 1]) + 1;
        engine.reorder([moved], index);
    }

    function remove(id: string) {
        engine.select(selectedIds.filter((selected) => selected !== id));
    }
</script>

<div class="flex flex-col gap-3">
    {#if items.length > 0}
        <div
            class="flex flex-col gap-1"
            use:dndzone={{
                items,
                type: 'merge',
                dropTargetStyle: {},
                transformDraggedElement: (element) => {
                    if (element) {
                        element.style.opacity = '0.5';
                    }
                },
            }}
            onconsider={(e) => (items = e.detail.items)}
            onfinalize={moveDropped}
        >
            {#each items as item, index (item.id)}
                <div>
                    <MergeFileItem
                        fileId={item.id}
                        first={index === 0}
                        removable={items.length > 1}
                        onremove={() => remove(item.id)}
                    />
                </div>
            {/each}
        </div>
    {/if}
    <p class="text-sm text-muted-foreground">{i18n._('toolbar.merge.tap_tip')}</p>
    <Button disabled={items.length < 2} onclick={() => ($mergeStep = 'options')}>
        {i18n._('toolbar.merge.next')}
        <ChevronRight size="16" />
    </Button>
</div>
