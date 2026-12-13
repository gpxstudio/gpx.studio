<script lang="ts">
    import * as Popover from '$lib/components/ui/popover';
    import { editMetadata } from '$lib/components/file-list/metadata/utils.svelte';
    import { type FileState } from '$lib/engine';
    import { type FileTreeNode } from '$lib/engine/selection-helpers';
    import MetadataForm from './MetadataForm.svelte';

    let {
        fileState,
        node,
        open = $bindable(),
    }: {
        fileState: FileState;
        node: FileTreeNode;
        open: boolean;
    } = $props();

    $effect(() => {
        if (!open) {
            editMetadata.current = false;
        }
    });
</script>

<Popover.Root bind:open>
    <Popover.Trigger class="-mx-1" />
    <Popover.Content side="top" sideOffset={22} alignOffset={30}>
        <!-- `open` follows `editMetadata`: both are reset -->
        <MetadataForm
            {fileState}
            {node}
            onsave={() => {
                editMetadata.current = false;
                open = false;
            }}
        />
    </Popover.Content>
</Popover.Root>
