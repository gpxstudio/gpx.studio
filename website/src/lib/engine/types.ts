import type { Readable } from 'svelte/store';
import type { FeatureCollection, LineString, Point } from 'geojson';
import type { Visibility } from '$lib/engine/file-visibility';
import type { CategoryIntervals } from '$lib/engine/trackpoint-categories';
import type { FileStructure, GlobalStatistics, NearbyWaypoint, SelectionPoint } from 'gpx-wasm';

export type { FileStatus, FolderEntry, UnsavedChoice, WorkspaceState } from './backend/types';

export type {
    Clipboard,
    WaypointDetails,
    MoveTarget,
    GlobalStatistics,
    SelectionPoint,
    NearbyWaypoint,
    FileStructure,
    FilesUpdate,
    Outcome,
    Selection,
    PathInfo,
    RouteNode,
    TrackNode,
    SegmentNode,
    WaypointNode,
} from 'gpx-wasm';

/**
 * How a merge puts the selected elements together: `connect` makes a single segment of their
 * trackpoints, `group` keeps them as they are, in the first one.
 */
export type MergeType = 'connect' | 'group';

/**
 * What a split cuts in two: the file, the route, the track or the segment of the trackpoint. Only
 * a trackpoint of a route cuts a route, and only one of a track cuts a track or a segment.
 */
export type SplitType = 'files' | 'routes' | 'tracks' | 'segments';

/**
 * How elements combine with the current selection: they `replace` it, are `add`ed to it, or are
 * `toggle`d (the ones already selected are removed). Adding and toggling only merge with elements
 * of the same kind in the same place (same file, same track for segments), otherwise the new
 * elements replace the selection.
 */
export type SelectMode = 'replace' | 'add' | 'toggle';

/** A segment of the map: the one of a route (`routeId`), or one of a track (`trackId`). */
export type SegmentProperties = {
    fileId: string;
    routeId?: string;
    trackId?: string;
    segmentId: string;
    /** Changes when the trackpoints of the segment change. */
    rev: string;
    /** Color of the route or track, or else the base color of the file. */
    color: string;
    /** Only when the route or track defines it. */
    opacity?: number;
    width?: number;
};

export type WaypointProperties = {
    fileId: string;
    waypointId: string;
    index: number;
    name?: string;
    sym?: string;
};

/** The data of a waypoint to create or to change. Empty strings are fields it does not have. */
export type NewWaypoint = {
    lng: number;
    lat: number;
    ele: number;
    name: string;
    desc: string;
    icon: string;
    link: string;
};

/** Everything the UI knows about one file. */
export type FileState = {
    structure: FileStructure;
    /**
     * Color of the file: the one defined by its routes and tracks if any, otherwise one from the
     * palette.
     */
    color: string;
    /** Global statistics of the file. */
    statistics: GlobalStatistics;
    /** One LineString feature per segment (of the routes, then of the tracks), in file order. */
    segments: FeatureCollection<LineString, SegmentProperties>;
    /** One Point feature per waypoint, in file order. */
    waypoints: FeatureCollection<Point, WaypointProperties>;
    /**
     * Visibility the user set explicitly (see `Visibility` and `isHidden`, `isSegmentHidden`,
     * `isWaypointHidden` in `file-visibility`). Hidden elements are still part of the statistics.
     */
    visibility: Visibility;
};

export const EMPTY_STATISTICS: GlobalStatistics = {
    totalDistance: 0,
    elevationGain: 0,
    elevationLoss: 0,
};

/**
 * New trackpoints for `Engine.route`, as arrays with an entry per trackpoint. The OSM attributes
 * are the names of the values (`undefined` when unknown), they are left unknown if missing.
 */
export type RoutePoints = {
    lng: ArrayLike<number>;
    lat: ArrayLike<number>;
    ele: ArrayLike<number>;
    surface?: readonly (string | undefined)[];
    highway?: readonly (string | undefined)[];
    sacScale?: readonly (string | undefined)[];
    mtbScale?: readonly (string | undefined)[];
};

/** Which data of the trackpoints a file is exported with (see `Engine.exportFile`). */
export type ExportOptions = {
    time: boolean;
    hr: boolean;
    cad: boolean;
    atemp: boolean;
    power: boolean;
    /** The OpenStreetMap data: surface, highway, SAC scale and MTB scale. */
    osm: boolean;
};

export const ALL_EXPORT_OPTIONS: ExportOptions = {
    time: true,
    hr: true,
    cad: true,
    atemp: true,
    power: true,
    osm: true,
};

/**
 * Statistics of the selection that are only read from the engine when something asks for them
 * (see `Engine.requestStatistics`). A metric can bring several arrays.
 */
export type StatisticsMetric =
    | 'speed'
    | 'hr'
    | 'cad'
    | 'atemp'
    | 'power'
    /** `slopeSegments`. */
    | 'slopeSegment'
    | 'surface'
    /** `highway`, `sacScale` and `mtbScale`. */
    | 'highway'
    /** `anchors`. */
    | 'anchors'
    /** `segments`. */
    | 'segments';

/**
 * The anchors of the routing tool among the trackpoints of the selection: the points that can be
 * dragged to reroute a segment, which are few of them. The arrays are as long as the number of
 * anchors, in the order of the trackpoints.
 */
export type SelectionAnchors = {
    /** Index of the anchor in the trackpoints of the selection. */
    indices: Uint32Array;
    /** Lowest map zoom level at which the anchor is shown (0 for the ends of the segments). */
    zooms: Uint8Array;
    /**
     * Index of the first trackpoint of each segment of the selection that has some: anchors that
     * are between two consecutive starts belong to the same segment.
     */
    segmentStarts: Uint32Array;
    /** Id of each of these segments. */
    segmentIds: string[];
    /**
     * Changes when the selected segments, or their trackpoints, change. The indices in the
     * selection (of trackpoints, of anchors) only mean something for one revision, which commands
     * that use them have to give.
     */
    revision: number;
};

/**
 * The segments of the selection that have trackpoints: segment `i` has the id `ids[i]`, and its
 * trackpoints go from `starts[i]` until the next start (or the last trackpoint).
 */
export type SelectionSegments = {
    starts: Uint32Array;
    ids: string[];
};

/**
 * The smoothed elevation segments of the selection, over which the slope is averaged, as the
 * intervals of trackpoints that belong to the same one: segment `i` starts at the trackpoint
 * `starts[i]` and lasts until the next start (or the last trackpoint), with a slope of
 * `slopes[i]` (%). Their length is in `SelectionStatistics.point`.
 */
export type SlopeSegments = {
    starts: Uint32Array;
    slopes: Float64Array;
};

/**
 * The statistics of the selection: its global statistics, and the values at each of its
 * trackpoints (all the selected segments, one after the other). The arrays are copies. What is
 * only needed for one trackpoint at a time (its time, its OSM data...) is read with `point`.
 *
 * Distances are cumulative over the whole selection. Distances are in km, speeds in km/h, times in
 * ms (timestamps since the epoch, as 64-bit integers), elevations in m and slopes in %.
 *
 * The values of the trackpoints that the selection does not have at all (for example the heart
 * rates, when no trackpoint has any) are `undefined`, and so are the ones that were not requested
 * (see `StatisticsMetric`). Otherwise they have one entry per trackpoint, missing measures are
 * NaN.
 */
export type SelectionStatistics = {
    global: GlobalStatistics;
    /** Number of trackpoints. */
    length: number;
    totalDistance: Float64Array;
    lng: Float64Array;
    lat: Float64Array;
    ele: Float64Array;
    nearbyWaypoints: NearbyWaypoint[];

    // the following need to be requested
    speed?: Float64Array;
    hr?: Float64Array;
    cad?: Float64Array;
    atemp?: Float64Array;
    power?: Float64Array;
    slopeSegments?: SlopeSegments;
    surface?: CategoryIntervals;
    highway?: CategoryIntervals;
    /** SAC hiking scale. */
    sacScale?: CategoryIntervals;
    /** Mountain biking scale. */
    mtbScale?: CategoryIntervals;
    anchors?: SelectionAnchors;
    segments?: SelectionSegments;

    /**
     * Global statistics of the trackpoints from `start` to `end` (both included), for example
     * the part of the elevation profile that was dragged over. `undefined` if the range is not
     * in the selection, or if the selection is not the current one anymore.
     */
    slice(start: number, end: number): Promise<GlobalStatistics | undefined>;
    /**
     * All the data of the trackpoint at `index`, for example the one hovered on the elevation
     * profile. `undefined` if it is not in the selection, or if the selection is not the current
     * one anymore.
     */
    point(index: number): Promise<SelectionPoint | undefined>;
};

export const EMPTY_SELECTION_STATISTICS: SelectionStatistics = {
    global: EMPTY_STATISTICS,
    length: 0,
    totalDistance: new Float64Array(),
    lng: new Float64Array(),
    lat: new Float64Array(),
    ele: new Float64Array(),
    nearbyWaypoints: [],
    slice: async () => undefined,
    point: async () => undefined,
};

export type StatisticsRequest = {
    /** Replaces the metrics needed by this consumer. Resolves when the missing ones are read. */
    set(metrics: Iterable<StatisticsMetric>): Promise<void>;
    /** The consumer does not need any metric anymore. */
    release(): void;
};

export type FileStatesCallback = (files: Map<string, Readable<FileState>>) => void;
