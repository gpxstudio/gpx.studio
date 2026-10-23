import { writable, type Writable } from 'svelte/store';
import type { Component } from 'svelte';
import {
    CalendarClock,
    Funnel,
    Group,
    MapPin,
    MountainSnow,
    Pencil,
    Scissors,
    SquareDashedMousePointer,
    Ungroup,
} from '@lucide/svelte';

export enum Tool {
    ROUTING,
    WAYPOINT,
    SCISSORS,
    TIME,
    MERGE,
    EXTRACT,
    ELEVATION,
    REDUCE,
    CLEAN,
}

export const currentTool: Writable<Tool | null> = writable(null);

export function toggleTool(tool: Tool) {
    currentTool.update((current) => (current === tool ? null : tool));
}

export type ToolDefinition = {
    tool: Tool;
    icon: Component;
    /** i18n key of the long label, used for tooltips */
    label: string;
    /** i18n key of the short label, used in menus */
    shortLabel: string;
};

export const tools: ToolDefinition[] = [
    {
        tool: Tool.ROUTING,
        icon: Pencil,
        label: 'toolbar.routing.tooltip',
        shortLabel: 'toolbar.routing.short',
    },
    {
        tool: Tool.WAYPOINT,
        icon: MapPin,
        label: 'toolbar.waypoint.tooltip',
        shortLabel: 'toolbar.waypoint.short',
    },
    {
        tool: Tool.SCISSORS,
        icon: Scissors,
        label: 'toolbar.scissors.tooltip',
        shortLabel: 'toolbar.scissors.short',
    },
    {
        tool: Tool.TIME,
        icon: CalendarClock,
        label: 'toolbar.time.tooltip',
        shortLabel: 'toolbar.time.short',
    },
    {
        tool: Tool.MERGE,
        icon: Group,
        label: 'toolbar.merge.tooltip',
        shortLabel: 'toolbar.merge.short',
    },
    {
        tool: Tool.EXTRACT,
        icon: Ungroup,
        label: 'toolbar.extract.tooltip',
        shortLabel: 'toolbar.extract.short',
    },
    {
        tool: Tool.ELEVATION,
        icon: MountainSnow,
        label: 'toolbar.elevation.button',
        shortLabel: 'toolbar.elevation.short',
    },
    {
        tool: Tool.REDUCE,
        icon: Funnel,
        label: 'toolbar.reduce.tooltip',
        shortLabel: 'toolbar.reduce.short',
    },
    {
        tool: Tool.CLEAN,
        icon: SquareDashedMousePointer,
        label: 'toolbar.clean.tooltip',
        shortLabel: 'toolbar.clean.short',
    },
];
