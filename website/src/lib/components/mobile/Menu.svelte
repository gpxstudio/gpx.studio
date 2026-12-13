<script lang="ts">
    import Export from '$lib/components/export/Export.svelte';
    import { exportState, ExportState } from '$lib/components/export/utils.svelte';
    import { editMetadata } from '$lib/components/file-list/metadata/utils.svelte';
    import { editStyle } from '$lib/components/file-list/style/utils.svelte';
    import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
    import { Button } from '$lib/components/ui/button/index.js';
    import { buttonVariants } from '$lib/components/ui/button/index.js';
    import {
        ChevronLeft,
        CircleEllipsis,
        Copy,
        Download,
        FileX,
        FolderOpen,
        Info,
        List,
        Maximize,
        PaintBucket,
        Plus,
        Settings,
        Trash2,
        Wrench,
    } from '@lucide/svelte';
    import SettingsPage from './Settings.svelte';
    import { createFile, createRouteFile, openFiles } from '$lib/actions/file-actions';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { engine } from '$lib/engine';
    import { currentTool, Tool, tools } from '$lib/components/toolbar/tools';
    import { mergeStep } from './merge';
    import ToolControls from './ToolControls.svelte';
    import { mapButtonClass } from './tool-layout';
    import { boundsManager } from '$lib/state/bounds';
    import { editTarget } from './edit-target';

    const { selection, files } = engine;

    // the metadata or the style shown in the bottom panel
    let editing = $derived(editMetadata.current || editStyle.current);

    let settingsOpen = $state(false);
</script>

<div class="absolute top-3 left-3 z-10">
    <div class="flex flex-row gap-1">
        {#if $selection.type !== 'empty' || $currentTool !== null}
            <Button
                variant="outline"
                size="icon-lg"
                class={mapButtonClass}
                onclick={() => {
                    if (editing) {
                        editMetadata.current = false;
                        editStyle.current = false;
                    } else if ($currentTool === Tool.MERGE && $mergeStep === 'options') {
                        $mergeStep = 'files';
                    } else if ($currentTool !== null) {
                        $currentTool = null;
                    } else {
                        engine.select([]);
                    }
                }}
            >
                <ChevronLeft />
            </Button>
        {/if}
        {#if $currentTool === null && !editing}
            <DropdownMenu.Root>
                <DropdownMenu.Trigger
                    class={buttonVariants({
                        variant: 'outline',
                        size: 'icon-lg',
                        class: mapButtonClass,
                    })}
                >
                    <CircleEllipsis />
                </DropdownMenu.Trigger>
                <DropdownMenu.Content>
                    <DropdownMenu.Group>
                        {#if $selection.type === 'empty'}
                            <DropdownMenu.Item onclick={createFile}>
                                <Plus size="16" />
                                {i18n._('menu.new_file')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item onclick={createRouteFile}>
                                <Plus size="16" />
                                {i18n._('menu.new_route_file')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Separator />
                            <DropdownMenu.Item onclick={openFiles}>
                                <FolderOpen size="16" />
                                {i18n._('menu.open')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Separator />
                            <DropdownMenu.Item
                                onclick={() => engine.deleteAll()}
                                disabled={$files.size === 0}
                            >
                                <FileX size="16" />
                                {i18n._('menu.delete_all')}
                            </DropdownMenu.Item>
                        {:else}
                            <DropdownMenu.Item
                                disabled={!editTarget($selection, 'metadata')}
                                onclick={() => (editMetadata.current = true)}
                            >
                                <Info size="16" />
                                {i18n._('menu.metadata.button')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item
                                disabled={!editTarget($selection, 'style')}
                                onclick={() => (editStyle.current = true)}
                            >
                                <PaintBucket size="16" />
                                {i18n._('menu.style.button')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Separator />
                            <DropdownMenu.Item onclick={() => engine.duplicate()}>
                                <Copy size="16" />
                                {i18n._('menu.duplicate')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Separator />
                            <DropdownMenu.Item
                                onclick={() => {
                                    boundsManager.centerMapOnSelection();
                                }}
                            >
                                <Maximize size="16" />
                                {i18n._('menu.center')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Separator />
                            <DropdownMenu.Item
                                onclick={() => (exportState.current = ExportState.SELECTION)}
                            >
                                <Download size="16" />
                                {i18n._('menu.export')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Separator />
                            <DropdownMenu.Item onclick={() => engine.delete()}>
                                <Trash2 size="16" />
                                {i18n._('menu.delete')}
                            </DropdownMenu.Item>
                        {/if}
                    </DropdownMenu.Group>
                </DropdownMenu.Content>
            </DropdownMenu.Root>
        {/if}
        {#if $selection.type !== 'empty' && $currentTool === null && !editing}
            <DropdownMenu.Root>
                <DropdownMenu.Trigger
                    class={buttonVariants({
                        variant: 'outline',
                        size: 'icon-lg',
                        class: mapButtonClass,
                    })}
                >
                    <Wrench />
                </DropdownMenu.Trigger>
                <DropdownMenu.Content>
                    <DropdownMenu.Group>
                        {#each tools as { tool, icon: Icon, shortLabel } (tool)}
                            <DropdownMenu.Item onclick={() => ($currentTool = tool)}>
                                <Icon size="18" class="size-4.5" />
                                {i18n._(shortLabel)}
                            </DropdownMenu.Item>
                        {/each}
                    </DropdownMenu.Group>
                </DropdownMenu.Content>
            </DropdownMenu.Root>
        {/if}
    </div>
</div>

<ToolControls />

<div class="absolute bottom-3 left-3 z-10">
    {#if $selection.type === 'empty' && $currentTool === null}
        <Button variant="outline" size="icon-lg" class={mapButtonClass}>
            <List />
        </Button>
    {/if}
</div>

<div class="absolute bottom-3 right-3 z-10">
    {#if $selection.type === 'empty' && $currentTool === null}
        <Button
            variant="outline"
            size="icon-lg"
            class={mapButtonClass}
            onclick={() => (settingsOpen = true)}
        >
            <Settings size="18" />
        </Button>
    {/if}
</div>

<SettingsPage bind:open={settingsOpen} />

<Export />
