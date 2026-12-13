<script lang="ts">
    import * as Popover from '$lib/components/ui/popover';
    import { editStyle } from '$lib/components/file-list/style/utils.svelte';
    import { type FileState } from '$lib/engine';
    import { type FileTreeNode } from '$lib/engine/selection-helpers';
    import StyleForm from './StyleForm.svelte';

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
            editStyle.current = false;
        }
    });
</script>

<Popover.Root bind:open>
    <Popover.Trigger class="-mx-1" />
    <Popover.Content side="top" sideOffset={22} alignOffset={30}>
        <!-- `open` follows `editStyle`: both are reset -->
        <StyleForm
            {fileState}
            {node}
            onsave={() => {
                editStyle.current = false;
                open = false;
            }}
        />
    </Popover.Content>
</Popover.Root>
