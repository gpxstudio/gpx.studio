<script lang="ts">
    import Export from '$lib/components/export/Export.svelte';
    import { exportState, ExportState } from '$lib/components/export/utils.svelte';
    import MetadataDialog from '$lib/components/file-list/metadata/MetadataDialog.svelte';
    import { editMetadata } from '$lib/components/file-list/metadata/utils.svelte';
    import StyleDialog from '$lib/components/file-list/style/StyleDialog.svelte';
    import { editStyle } from '$lib/components/file-list/style/utils.svelte';
    import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
    import { Button } from '$lib/components/ui/button/index.js';
    import { buttonVariants } from '$lib/components/ui/button/index.js';
    import {
        CalendarClock,
        ChevronLeft,
        CircleEllipsis,
        Download,
        FolderOpen,
        Funnel,
        Group,
        Info,
        Languages,
        Layers,
        List,
        MapPin,
        Maximize,
        Moon,
        MountainSnow,
        PaintBucket,
        Pencil,
        PersonStanding,
        Plus,
        Ruler,
        Scissors,
        Settings,
        SquareDashedMousePointer,
        Sun,
        Thermometer,
        Trash2,
        Ungroup,
        Wrench,
        Zap,
    } from '@lucide/svelte';
    import { createFile, openFiles } from '$lib/actions/file-actions';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { engine } from '$lib/engine';
    import { currentTool, Tool } from '../toolbar/tools';
    import { boundsManager } from '$lib/state/bounds';
    import { languages } from '$lib/i18n/languages';
    import { getURLForLanguage } from '$lib/utils';
    import { mode, setMode } from 'mode-watcher';
    import { settings } from '$lib/state/settings';

    const { selection } = engine;
    const { distanceUnits, velocityUnits, temperatureUnits, streetViewSource } = settings;
</script>

<div class="absolute top-3 left-3 z-10">
    <div class="flex flex-row gap-1">
        {#if $selection.type !== 'empty'}
            <Button
                variant="outline"
                onclick={() => {
                    if ($currentTool !== null) {
                        $currentTool = null;
                    } else {
                        engine.select([]);
                    }
                }}
            >
                <ChevronLeft />
            </Button>
        {/if}
        {#if $currentTool === null}
            <DropdownMenu.Root>
                <DropdownMenu.Trigger class={buttonVariants({ variant: 'outline' })}>
                    <CircleEllipsis />
                </DropdownMenu.Trigger>
                <DropdownMenu.Content>
                    <DropdownMenu.Group>
                        {#if $selection.type === 'empty'}
                            <DropdownMenu.Item onclick={createFile}>
                                <Plus size="16" />
                                {i18n._('menu.new')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item onclick={openFiles}>
                                <FolderOpen size="16" />
                                {i18n._('menu.open')}
                            </DropdownMenu.Item>
                        {:else}
                            <DropdownMenu.Item onclick={() => (editMetadata.current = true)}>
                                <Info size="16" />
                                {i18n._('menu.metadata.button')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item onclick={() => (editStyle.current = true)}>
                                <PaintBucket size="16" />
                                {i18n._('menu.style.button')}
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
        {#if $selection.type !== 'empty' && $currentTool === null}
            <DropdownMenu.Root>
                <DropdownMenu.Trigger class={buttonVariants({ variant: 'outline' })}>
                    <Wrench />
                </DropdownMenu.Trigger>
                <DropdownMenu.Content>
                    <DropdownMenu.Group>
                        <DropdownMenu.Item
                            onclick={() => {
                                $currentTool = Tool.ROUTING;
                            }}
                        >
                            <Pencil size="18" class="size-4.5" />
                            {i18n._('toolbar.routing.short')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                            onclick={() => {
                                $currentTool = Tool.WAYPOINT;
                            }}
                        >
                            <MapPin size="18" class="size-4.5" />
                            {i18n._('toolbar.waypoint.short')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                            onclick={() => {
                                $currentTool = Tool.SCISSORS;
                            }}
                        >
                            <Scissors size="18" class="size-4.5" />
                            {i18n._('toolbar.scissors.short')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                            onclick={() => {
                                $currentTool = Tool.TIME;
                            }}
                        >
                            <CalendarClock size="18" class="size-4.5" />
                            {i18n._('toolbar.time.short')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                            onclick={() => {
                                $currentTool = Tool.MERGE;
                            }}
                        >
                            <Group size="18" class="size-4.5" />
                            {i18n._('toolbar.merge.short')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                            onclick={() => {
                                $currentTool = Tool.EXTRACT;
                            }}
                        >
                            <Ungroup size="18" class="size-4.5" />
                            {i18n._('toolbar.extract.short')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                            onclick={() => {
                                $currentTool = Tool.ELEVATION;
                            }}
                        >
                            <MountainSnow size="18" class="size-4.5" />
                            {i18n._('toolbar.elevation.short')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                            onclick={() => {
                                $currentTool = Tool.REDUCE;
                            }}
                        >
                            <Funnel size="18" class="size-4.5" />
                            {i18n._('toolbar.reduce.short')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item
                            onclick={() => {
                                $currentTool = Tool.CLEAN;
                            }}
                        >
                            <SquareDashedMousePointer size="18" class="size-4.5" />
                            {i18n._('toolbar.clean.short')}
                        </DropdownMenu.Item>
                    </DropdownMenu.Group>
                </DropdownMenu.Content>
            </DropdownMenu.Root>
        {/if}
    </div>
</div>

<div class="absolute bottom-3 left-3 z-10">
    {#if $selection.type !== 'empty'}
        <Button variant="outline">
            <List />
        </Button>
    {/if}
</div>

<div class="absolute bottom-3 right-3 z-10">
    {#if $selection.type !== 'empty'}
        <DropdownMenu.Root>
            <DropdownMenu.Trigger class={buttonVariants({ variant: 'outline' })}>
                <Settings size="18" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Content>
                <DropdownMenu.Group>
                    <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger>
                            <Ruler size="16" />{i18n._('menu.distance_units')}
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.SubContent>
                            <DropdownMenu.RadioGroup bind:value={$distanceUnits}>
                                <DropdownMenu.RadioItem value="metric"
                                    >{i18n._('menu.metric')}</DropdownMenu.RadioItem
                                >
                                <DropdownMenu.RadioItem value="imperial"
                                    >{i18n._('menu.imperial')}</DropdownMenu.RadioItem
                                >
                                <DropdownMenu.RadioItem value="nautical"
                                    >{i18n._('menu.nautical')}</DropdownMenu.RadioItem
                                >
                            </DropdownMenu.RadioGroup>
                        </DropdownMenu.SubContent>
                    </DropdownMenu.Sub>
                    <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger>
                            <Zap size="16" />{i18n._('menu.velocity_units')}
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.SubContent>
                            <DropdownMenu.RadioGroup bind:value={$velocityUnits}>
                                <DropdownMenu.RadioItem value="speed"
                                    >{i18n._('quantities.speed')}</DropdownMenu.RadioItem
                                >
                                <DropdownMenu.RadioItem value="pace"
                                    >{i18n._('quantities.pace')}</DropdownMenu.RadioItem
                                >
                            </DropdownMenu.RadioGroup>
                        </DropdownMenu.SubContent>
                    </DropdownMenu.Sub>
                    <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger>
                            <Thermometer size="16" />{i18n._('menu.temperature_units')}
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.SubContent>
                            <DropdownMenu.RadioGroup bind:value={$temperatureUnits}>
                                <DropdownMenu.RadioItem value="celsius"
                                    >{i18n._('menu.celsius')}</DropdownMenu.RadioItem
                                >
                                <DropdownMenu.RadioItem value="fahrenheit"
                                    >{i18n._('menu.fahrenheit')}</DropdownMenu.RadioItem
                                >
                            </DropdownMenu.RadioGroup>
                        </DropdownMenu.SubContent>
                    </DropdownMenu.Sub>
                    <DropdownMenu.Separator />
                    <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger>
                            <Languages size="16" />
                            {i18n._('menu.language')}
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.SubContent>
                            <DropdownMenu.RadioGroup value={i18n.lang}>
                                {#each Object.entries(languages) as [lang, label]}
                                    <a href={getURLForLanguage(lang, '/app')}>
                                        <DropdownMenu.RadioItem value={lang}
                                            >{label}</DropdownMenu.RadioItem
                                        >
                                    </a>
                                {/each}
                            </DropdownMenu.RadioGroup>
                        </DropdownMenu.SubContent>
                    </DropdownMenu.Sub>
                    <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger>
                            {#if mode.current === 'light' || !mode.current}
                                <Sun size="16" />
                            {:else}
                                <Moon size="16" />
                            {/if}
                            {i18n._('menu.mode')}
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.SubContent>
                            <DropdownMenu.RadioGroup
                                value={mode.current ?? 'light'}
                                onValueChange={(value) => {
                                    setMode(value as 'light' | 'dark');
                                }}
                            >
                                <DropdownMenu.RadioItem value="light"
                                    >{i18n._('menu.light')}</DropdownMenu.RadioItem
                                >
                                <DropdownMenu.RadioItem value="dark"
                                    >{i18n._('menu.dark')}</DropdownMenu.RadioItem
                                >
                            </DropdownMenu.RadioGroup>
                        </DropdownMenu.SubContent>
                    </DropdownMenu.Sub>
                    <DropdownMenu.Separator />
                    <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger>
                            <PersonStanding size="16" />
                            {i18n._('menu.street_view_source')}
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.SubContent>
                            <DropdownMenu.RadioGroup bind:value={$streetViewSource}>
                                <DropdownMenu.RadioItem value="mapillary"
                                    >{i18n._('menu.mapillary')}</DropdownMenu.RadioItem
                                >
                                <DropdownMenu.RadioItem value="google"
                                    >{i18n._('menu.google')}</DropdownMenu.RadioItem
                                >
                            </DropdownMenu.RadioGroup>
                        </DropdownMenu.SubContent>
                    </DropdownMenu.Sub>
                    <DropdownMenu.Item onclick={() => {}}>
                        <Layers size="16" />
                        {i18n._('menu.layers')}
                    </DropdownMenu.Item>
                </DropdownMenu.Group>
            </DropdownMenu.Content>
        </DropdownMenu.Root>
    {/if}
</div>

<!-- <MetadataDialog bind:open={editMetadata.current} {fileState} {node} />
<StyleDialog bind:open={editStyle.current} {fileState} {node} /> -->
<Export />
