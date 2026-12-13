<script lang="ts">
    import { Button } from '$lib/components/ui/button';
    import { GripVertical, X } from '@lucide/svelte';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { engine } from '$lib/engine';

    let {
        fileId,
        first,
        removable,
        onremove,
    }: {
        fileId: string;
        /** the file that the others are merged into */
        first: boolean;
        removable: boolean;
        onremove: () => void;
    } = $props();

    const { files } = engine;

    let file = $derived($files.get(fileId));
</script>

<div
    class="flex flex-row items-center gap-2 rounded-lg border bg-background pl-2 h-11 {first
        ? 'font-semibold'
        : ''}"
>
    <GripVertical size="16" class="shrink-0 text-muted-foreground" />
    {#if $file}
        <span class="size-3 shrink-0 rounded-full" style="background-color: {$file.color}"></span>
        <span class="grow truncate">{$file.structure.name}</span>
    {:else}
        <span class="grow"></span>
    {/if}
    <Button
        variant="ghost"
        size="icon-lg"
        disabled={!removable}
        aria-label={i18n._('menu.delete')}
        onclick={onremove}
    >
        <X size="16" />
    </Button>
</div>
