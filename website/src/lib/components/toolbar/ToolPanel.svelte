<script lang="ts">
    import { Tool, currentTool } from '$lib/components/toolbar/tools';
    import Routing from '$lib/components/toolbar/tools/routing/Routing.svelte';
    import Scissors from '$lib/components/toolbar/tools/scissors/Scissors.svelte';
    import Waypoint from '$lib/components/toolbar/tools/waypoint/Waypoint.svelte';
    import Time from '$lib/components/toolbar/tools/Time.svelte';
    import Merge from '$lib/components/toolbar/tools/Merge.svelte';
    import Elevation from '$lib/components/toolbar/tools/Elevation.svelte';
    import Extract from '$lib/components/toolbar/tools/Extract.svelte';
    import Clean from '$lib/components/toolbar/tools/Clean.svelte';
    import Reduce from '$lib/components/toolbar/tools/reduce/Reduce.svelte';
    import { settings } from '$lib/state/settings';

    // Renders the settings of the current tool, without any layout around it,
    // so that it can be placed in the desktop toolbar or in the mobile menu.
    let {
        class: className = '',
        minimizable = true,
        mobile = false,
    }: {
        /** passed to the tool component, e.g. to override its max width */
        class?: string;
        /** whether the routing tool can be collapsed to a single button */
        minimizable?: boolean;
        /** whether the tool is shown on a small screen, which some tools are made for */
        mobile?: boolean;
    } = $props();

    const { minimizeRoutingMenu } = settings;
</script>

{#if $currentTool === Tool.ROUTING}
    <Routing {minimizable} bind:minimized={$minimizeRoutingMenu} class={className} />
{:else if $currentTool === Tool.SCISSORS}
    <Scissors class={className} />
{:else if $currentTool === Tool.WAYPOINT}
    <Waypoint class={className} />
{:else if $currentTool === Tool.TIME}
    <Time class={className} />
{:else if $currentTool === Tool.MERGE}
    <Merge class={className} {mobile} />
{:else if $currentTool === Tool.ELEVATION}
    <Elevation class={className} />
{:else if $currentTool === Tool.EXTRACT}
    <Extract class={className} />
{:else if $currentTool === Tool.CLEAN}
    <Clean class={className} />
{:else if $currentTool === Tool.REDUCE}
    <Reduce class={className} />
{/if}
