<script lang="ts">
    import * as Card from '$lib/components/ui/card';
    import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
    import { Button, buttonVariants } from '$lib/components/ui/button/index.js';
    import {
        ArrowRightLeft,
        EllipsisVertical,
        House,
        Repeat,
        RouteOff,
        Redo2,
        Scissors,
        Undo2,
    } from '@lucide/svelte';
    import { currentTool, Tool } from '$lib/components/toolbar/tools';
    import ToolPanel from '$lib/components/toolbar/ToolPanel.svelte';
    import RoutingController, {
        routeBackToStart,
    } from '$lib/components/toolbar/tools/routing/RoutingController.svelte';
    import { routingProfiles } from '$lib/components/toolbar/tools/routing/routing';
    import { getRoutingProfileIcon } from '$lib/components/toolbar/tools/routing/profile-icon';
    import SplitController from '$lib/components/toolbar/tools/scissors/SplitController.svelte';
    import { splitAs, SplitType } from '$lib/components/toolbar/tools/scissors/scissors';
    import { mapButtonClass, mobileToolLayout } from './tool-layout';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { settings } from '$lib/state/settings';
    import { engine } from '$lib/engine';

    // The controls of the current tool that are shown on top of the map, the bottom panel
    // showing the others.

    const { routing, routingProfile } = settings;
    const { selection, canUndo, canRedo } = engine;

    let layout = $derived($currentTool === null ? null : mobileToolLayout[$currentTool]);

    // the routing tool works on files, tracks and segments, not on waypoints
    let validRoutingSelection = $derived(
        $selection.type === 'file' || $selection.type === 'track' || $selection.type === 'segment'
    );

    const ROUTING_OFF = 'off';
    let ProfileIcon = $derived($routing ? getRoutingProfileIcon($routingProfile) : RouteOff);
</script>

{#if $currentTool !== null}
    <div class="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex flex-row gap-1">
        <Button
            variant="outline"
            class={mapButtonClass}
            disabled={!$canUndo}
            aria-label={i18n._('menu.undo')}
            onclick={() => engine.undo()}
        >
            <Undo2 />
        </Button>
        <Button
            variant="outline"
            class={mapButtonClass}
            disabled={!$canRedo}
            aria-label={i18n._('menu.redo')}
            onclick={() => engine.redo()}
        >
            <Redo2 />
        </Button>
    </div>
{/if}

{#if $currentTool === Tool.ROUTING}
    <RoutingController />
    <div class="absolute bottom-3 left-3 z-10">
        <DropdownMenu.Root>
            <DropdownMenu.Trigger
                class={buttonVariants({ variant: 'outline', class: mapButtonClass })}
            >
                {#if ProfileIcon}
                    <ProfileIcon />
                {/if}
                {$routing
                    ? i18n._(`toolbar.routing.activities.${$routingProfile}`)
                    : i18n._('toolbar.routing.off')}
            </DropdownMenu.Trigger>
            <DropdownMenu.Content side="top" align="start">
                <DropdownMenu.Label>{i18n._('toolbar.routing.activity')}</DropdownMenu.Label>
                <DropdownMenu.RadioGroup
                    value={$routing ? $routingProfile : ROUTING_OFF}
                    onValueChange={(value) => {
                        if (value === ROUTING_OFF) {
                            $routing = false;
                        } else {
                            $routing = true;
                            $routingProfile = value as typeof $routingProfile;
                        }
                    }}
                >
                    {#each Object.keys(routingProfiles) as profile}
                        <DropdownMenu.RadioItem value={profile}>
                            {i18n._(`toolbar.routing.activities.${profile}`)}
                        </DropdownMenu.RadioItem>
                    {/each}
                    <DropdownMenu.Separator />
                    <DropdownMenu.RadioItem value={ROUTING_OFF}>
                        {i18n._('toolbar.routing.off')}
                    </DropdownMenu.RadioItem>
                </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
        </DropdownMenu.Root>
    </div>
    <div class="absolute bottom-3 right-3 z-10">
        <DropdownMenu.Root>
            <DropdownMenu.Trigger
                class={buttonVariants({ variant: 'outline', class: mapButtonClass })}
            >
                <EllipsisVertical />
            </DropdownMenu.Trigger>
            <DropdownMenu.Content side="top" align="end">
                <DropdownMenu.Item
                    disabled={!validRoutingSelection}
                    onclick={() => engine.reverse()}
                >
                    <ArrowRightLeft size="16" />
                    {i18n._('toolbar.routing.reverse.button')}
                </DropdownMenu.Item>
                <DropdownMenu.Item disabled={!validRoutingSelection} onclick={routeBackToStart}>
                    <House size="16" />
                    {i18n._('toolbar.routing.route_back_to_start.button')}
                </DropdownMenu.Item>
                <DropdownMenu.Item
                    disabled={!validRoutingSelection}
                    onclick={() => engine.roundTrip()}
                >
                    <Repeat size="16" />
                    {i18n._('toolbar.routing.round_trip.button')}
                </DropdownMenu.Item>
            </DropdownMenu.Content>
        </DropdownMenu.Root>
    </div>
{:else if $currentTool === Tool.SCISSORS}
    <SplitController />
    <div class="absolute bottom-3 right-3 z-10">
        <DropdownMenu.Root>
            <DropdownMenu.Trigger
                class={buttonVariants({ variant: 'outline', class: mapButtonClass })}
            >
                <Scissors />
                {i18n._('gpx.' + $splitAs)}
            </DropdownMenu.Trigger>
            <DropdownMenu.Content side="top" align="end">
                <DropdownMenu.Label>{i18n._('toolbar.scissors.split_as')}</DropdownMenu.Label>
                <DropdownMenu.RadioGroup bind:value={$splitAs}>
                    {#each Object.values(SplitType) as splitType}
                        <DropdownMenu.RadioItem value={splitType}>
                            {i18n._('gpx.' + splitType)}
                        </DropdownMenu.RadioItem>
                    {/each}
                </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
        </DropdownMenu.Root>
    </div>
{:else if layout === 'top'}
    <div
        class="absolute top-14 left-3 right-3 z-10 max-h-[calc(100%-7rem)] overflow-y-auto rounded-md shadow-md"
    >
        <Card.Root class="rounded-md border-none py-2.5">
            <Card.Content class="px-2.5">
                <ToolPanel class="max-w-none" />
            </Card.Content>
        </Card.Root>
    </div>
{/if}
