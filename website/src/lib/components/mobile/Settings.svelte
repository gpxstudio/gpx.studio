<script lang="ts">
    import * as Sheet from '$lib/components/ui/sheet/index.js';
    import { Button } from '$lib/components/ui/button/index.js';
    import * as Item from '$lib/components/ui/item/index.js';
    import * as RadioGroup from '$lib/components/ui/radio-group/index.js';
    import {
        ChevronLeft,
        ChevronRight,
        Languages,
        Layers,
        Moon,
        PersonStanding,
        Ruler,
        Sun,
        Thermometer,
        X,
        Zap,
    } from '@lucide/svelte';
    import { fly } from 'svelte/transition';
    import { goto } from '$app/navigation';
    import type { Component } from 'svelte';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { languages } from '$lib/i18n/languages';
    import { getURLForLanguage } from '$lib/utils';
    import { mode, setMode } from 'mode-watcher';
    import { settings } from '$lib/state/settings';

    let { open = $bindable(false) }: { open?: boolean } = $props();

    const { distanceUnits, velocityUnits, temperatureUnits, streetViewSource } = settings;

    type Option = { value: string; label: string };
    type Page = {
        title: string;
        icon: Component;
        options: Option[];
        value: string;
        select: (value: string) => void;
    };

    // getters so labels and values follow the current language and settings
    const pages: Record<string, Page> = {
        get distance() {
            return {
                title: i18n._('menu.distance_units'),
                icon: Ruler,
                options: [
                    { value: 'metric', label: i18n._('menu.metric') },
                    { value: 'imperial', label: i18n._('menu.imperial') },
                    { value: 'nautical', label: i18n._('menu.nautical') },
                ],
                value: $distanceUnits,
                select: (value: string) => ($distanceUnits = value as typeof $distanceUnits),
            };
        },
        get velocity() {
            return {
                title: i18n._('menu.velocity_units'),
                icon: Zap,
                options: [
                    { value: 'speed', label: i18n._('quantities.speed') },
                    { value: 'pace', label: i18n._('quantities.pace') },
                ],
                value: $velocityUnits,
                select: (value: string) => ($velocityUnits = value as typeof $velocityUnits),
            };
        },
        get temperature() {
            return {
                title: i18n._('menu.temperature_units'),
                icon: Thermometer,
                options: [
                    { value: 'celsius', label: i18n._('menu.celsius') },
                    { value: 'fahrenheit', label: i18n._('menu.fahrenheit') },
                ],
                value: $temperatureUnits,
                select: (value: string) => ($temperatureUnits = value as typeof $temperatureUnits),
            };
        },
        get language() {
            return {
                title: i18n._('menu.language'),
                icon: Languages,
                options: Object.entries(languages).map(([value, label]) => ({ value, label })),
                value: i18n.lang,
                select: (value: string) => goto(getURLForLanguage(value, '/app')),
            };
        },
        get mode() {
            return {
                title: i18n._('menu.mode'),
                icon: mode.current === 'dark' ? Moon : Sun,
                options: [
                    { value: 'light', label: i18n._('menu.light') },
                    { value: 'dark', label: i18n._('menu.dark') },
                ],
                value: mode.current ?? 'light',
                select: (value: string) => setMode(value as 'light' | 'dark'),
            };
        },
        get streetView() {
            return {
                title: i18n._('menu.street_view_source'),
                icon: PersonStanding,
                options: [
                    { value: 'mapillary', label: i18n._('menu.mapillary') },
                    { value: 'google', label: i18n._('menu.google') },
                ],
                value: $streetViewSource,
                select: (value: string) => ($streetViewSource = value as typeof $streetViewSource),
            };
        },
    };

    const sections: (keyof typeof pages)[][] = [
        ['distance', 'velocity', 'temperature'],
        ['language', 'mode'],
        ['streetView'],
    ];

    let current: keyof typeof pages | null = $state(null);
    let direction = $state(1);

    function navigate(page: keyof typeof pages | null) {
        direction = page === null ? -1 : 1;
        current = page;
    }

    function currentLabel(page: Page) {
        const value = page.value;
        return page.options.find((option) => option.value === value)?.label ?? '';
    }

    $effect(() => {
        if (!open) {
            current = null;
        }
    });
</script>

<Sheet.Root bind:open>
    <Sheet.Content
        side="right"
        showCloseButton={false}
        class="w-full! max-w-none! gap-0 border-0 bg-background overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
        <Sheet.Header class="flex-row items-center gap-0 h-14 px-2 py-0 shrink-0 border-b">
            {#if current !== null}
                <Button variant="ghost" size="icon" onclick={() => navigate(null)}>
                    <ChevronLeft class="size-6" />
                </Button>
            {:else}
                <div class="size-9"></div>
            {/if}
            <Sheet.Title class="grow text-center truncate">
                {current === null ? i18n._('menu.settings') : pages[current].title}
            </Sheet.Title>
            <Sheet.Close>
                {#snippet child({ props })}
                    <Button variant="ghost" size="icon" {...props}>
                        <X class="size-5" />
                    </Button>
                {/snippet}
            </Sheet.Close>
        </Sheet.Header>
        <div class="relative grow min-h-0">
            {#key current}
                <div
                    class="absolute inset-0 overflow-y-auto p-4 flex flex-col gap-4"
                    in:fly={{ x: 100 * direction + '%', duration: 200 }}
                    out:fly={{ x: -100 * direction + '%', duration: 200 }}
                >
                    {#if current === null}
                        {#each sections as section}
                            <Item.Group class="gap-0 rounded-xl border bg-card">
                                {#each section as key, i}
                                    {@const page = pages[key]}
                                    {#if i > 0}
                                        <Item.Separator class="my-0" />
                                    {/if}
                                    {@render navigationItem(
                                        page.icon,
                                        page.title,
                                        () => navigate(key),
                                        currentLabel(page)
                                    )}
                                {/each}
                            </Item.Group>
                        {/each}
                        <Item.Group class="gap-0 rounded-xl border bg-card">
                            {@render navigationItem(Layers, i18n._('menu.layers'), () => {})}
                        </Item.Group>
                    {:else}
                        {@const page = pages[current]}
                        <RadioGroup.Root
                            value={page.value}
                            onValueChange={(value) => page.select(value)}
                        >
                            <Item.Group class="gap-0 rounded-xl border bg-card">
                                {#each page.options as option, i}
                                    {#if i > 0}
                                        <Item.Separator class="my-0" />
                                    {/if}
                                    <Item.Root class="rounded-none active:bg-muted">
                                        {#snippet child({ props })}
                                            <label {...props}>
                                                <Item.Content>
                                                    <Item.Title>{option.label}</Item.Title>
                                                </Item.Content>
                                                <Item.Actions>
                                                    <RadioGroup.Item value={option.value} />
                                                </Item.Actions>
                                            </label>
                                        {/snippet}
                                    </Item.Root>
                                {/each}
                            </Item.Group>
                        </RadioGroup.Root>
                    {/if}
                </div>
            {/key}
        </div>
    </Sheet.Content>
</Sheet.Root>

{#snippet navigationItem(Icon: Component, title: string, onclick: () => void, value?: string)}
    <Item.Root class="rounded-none active:bg-muted">
        {#snippet child({ props })}
            <button {...props} {onclick}>
                <Item.Media variant="icon">
                    <Icon />
                </Item.Media>
                <Item.Content>
                    <Item.Title>{title}</Item.Title>
                </Item.Content>
                <Item.Actions class="text-muted-foreground">
                    {#if value}
                        <span class="truncate">{value}</span>
                    {/if}
                    <ChevronRight class="size-4" />
                </Item.Actions>
            </button>
        {/snippet}
    </Item.Root>
{/snippet}
