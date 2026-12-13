import { Tool } from '$lib/components/toolbar/tools';

/** Where the settings of a tool are shown on small screens. */
export type MobileToolLayout =
    /** controls of its own, floating over the map and in the bottom panel */
    | 'custom'
    /** the tool panel replaces the statistics and the elevation profile */
    | 'replace'
    /** the tool panel is shown below the elevation profile */
    | 'below';

export const mobileToolLayout: Record<Tool, MobileToolLayout> = {
    [Tool.ROUTING]: 'custom',
    [Tool.WAYPOINT]: 'replace',
    [Tool.SCISSORS]: 'custom',
    [Tool.TIME]: 'replace',
    [Tool.MERGE]: 'replace',
    [Tool.EXTRACT]: 'replace',
    [Tool.ELEVATION]: 'below',
    [Tool.REDUCE]: 'replace',
    [Tool.CLEAN]: 'replace',
};

// the outline variant is translucent in dark mode, make it opaque on top of the map
export const mapButtonClass = 'bg-background dark:bg-background dark:hover:bg-muted';
