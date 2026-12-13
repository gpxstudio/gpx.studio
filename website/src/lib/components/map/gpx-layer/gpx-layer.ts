import { get, type Readable } from 'svelte/store';
import {
    type GeoJSONSource,
    type FilterSpecification,
    type MapLayerMouseEvent,
    type MapLayerTouchEvent,
    Point,
} from 'maplibre-gl';
import { map } from '$lib/components/map/map';
import { waypointPopup } from './gpx-layer-popup';
import { closestPointIndexIn } from '$lib/geo/closest-point';
import { getElevation, loadSVGIcon } from '$lib/utils';
import { selectedWaypoint } from '$lib/components/toolbar/tools/waypoint/waypoint';
import { getSvgForSymbol, getSymbolKey, WAYPOINT_MARKER_SIZE } from '$lib/data/symbols';
import { engine, type FileState, type Selection } from '$lib/engine';
import { isCovered, hasSelectionWithin, type FileTreeNode } from '$lib/engine/selection-helpers';
import { isSegmentHidden, isWaypointHidden } from '$lib/engine/file-visibility';
import { settings } from '$lib/state/settings';
import { currentTool, Tool } from '$lib/components/toolbar/tools';
import { splitAtPoint } from '$lib/components/toolbar/tools/scissors/scissors';
import { mapCursor, MapCursorState } from '$lib/state/map-cursor';
import { ANCHOR_LAYER_KEY } from '$lib/components/map/style';
import { hoveredTrackpoint } from '$lib/state/selection-statistics';
import { addToMerge, mergeStep } from '$lib/components/mobile/merge';
import { canHover, smallScreen } from '$lib/state/interface.svelte';

const { directionMarkers, treeFileView, defaultOpacity, defaultWidth } = settings;

export class GPXLayer {
    fileId: string;
    file: Readable<FileState>;
    layerColor: string = '';
    selectionState: Selection = { type: 'empty' };
    selected: boolean = false;
    currentWaypointData: GeoJSON.FeatureCollection | null = null;
    draggedWaypointIndex: number | null = null;
    draggingStartingPosition: Point = new Point(0, 0);
    hoversTrackpoint: boolean = false;
    unsubscribe: (() => void)[] = [];

    updateBinded: () => void = this.update.bind(this);
    layerOnMouseEnterBinded: (e: MapLayerMouseEvent) => void = this.layerOnMouseEnter.bind(this);
    layerOnMouseLeaveBinded: () => void = this.layerOnMouseLeave.bind(this);
    layerOnMouseMoveBinded: (e: MapLayerMouseEvent) => void = this.layerOnMouseMove.bind(this);
    layerOnClickBinded: (e: MapLayerMouseEvent) => void = this.layerOnClick.bind(this);
    layerOnContextMenuBinded: (e: MapLayerMouseEvent) => void = this.layerOnContextMenu.bind(this);
    waypointLayerOnMouseEnterBinded: (e: MapLayerMouseEvent) => void =
        this.waypointLayerOnMouseEnter.bind(this);
    waypointLayerOnMouseLeaveBinded: (e: MapLayerMouseEvent) => void =
        this.waypointLayerOnMouseLeave.bind(this);
    waypointLayerOnClickBinded: (e: MapLayerMouseEvent) => void =
        this.waypointLayerOnClick.bind(this);
    waypointLayerOnMouseDownBinded: (e: MapLayerMouseEvent) => void =
        this.waypointLayerOnMouseDown.bind(this);
    waypointLayerOnTouchStartBinded: (e: MapLayerTouchEvent) => void =
        this.waypointLayerOnTouchStart.bind(this);
    waypointLayerOnMouseMoveBinded: (e: MapLayerMouseEvent | MapLayerTouchEvent) => void =
        this.waypointLayerOnMouseMove.bind(this);
    waypointLayerOnMouseUpBinded: (e: MapLayerMouseEvent | MapLayerTouchEvent) => void =
        this.waypointLayerOnMouseUp.bind(this);

    constructor(fileId: string, file: Readable<FileState>) {
        this.fileId = fileId;
        this.file = file;
        this.unsubscribe.push(
            map.subscribe(($map) => {
                if ($map) {
                    $map.on('style.load', this.updateBinded);
                    this.update();
                }
            })
        );
        this.unsubscribe.push(file.subscribe(this.updateBinded));
        this.unsubscribe.push(
            engine.selection.subscribe(($selection) => {
                this.selectionState = $selection;
                const newSelected = hasSelectionWithin($selection, this.fileNode());
                if (this.selected || newSelected) {
                    this.selected = newSelected;
                    this.update();
                }
                if (newSelected) {
                    this.moveToFront();
                }
            })
        );
        this.unsubscribe.push(directionMarkers.subscribe(this.updateBinded));
    }

    fileNode(): FileTreeNode {
        return { type: 'file', fileId: this.fileId };
    }

    /** The node of a segment of the map: its route, which has no other, or the segment itself. */
    segmentNode(properties: GeoJSON.GeoJsonProperties): FileTreeNode {
        if (properties!.routeId !== undefined) {
            return { type: 'route', fileId: this.fileId, routeId: properties!.routeId };
        }
        return {
            type: 'segment',
            fileId: this.fileId,
            trackId: properties!.trackId,
            segmentId: properties!.segmentId,
        };
    }

    update() {
        const _map = get(map);
        const layerEventManager = map.layerEventManager;
        const state = get(this.file);
        if (!_map || !layerEventManager) {
            return;
        }

        if (this.layerColor !== state.color) {
            this.layerColor = state.color;
        }

        this.loadIcons();

        try {
            const source = _map.getSource(this.fileId) as GeoJSONSource | undefined;
            if (source) {
                source.setData(this.getGeoJSON());
            } else {
                _map.addSource(this.fileId, {
                    type: 'geojson',
                    data: this.getGeoJSON(),
                });
            }

            if (!_map.getLayer(this.fileId)) {
                _map.addLayer(
                    {
                        id: this.fileId,
                        type: 'line',
                        source: this.fileId,
                        layout: {
                            'line-join': 'round',
                            'line-cap': 'round',
                        },
                        paint: {
                            'line-color': ['get', 'color'],
                            'line-width': ['get', 'width'],
                            'line-opacity': ['get', 'opacity'],
                        },
                    },
                    ANCHOR_LAYER_KEY.tracks
                );

                layerEventManager.on('click', this.fileId, this.layerOnClickBinded);
                layerEventManager.on('contextmenu', this.fileId, this.layerOnContextMenuBinded);
                layerEventManager.on('mouseenter', this.fileId, this.layerOnMouseEnterBinded);
                layerEventManager.on('mouseleave', this.fileId, this.layerOnMouseLeaveBinded);
                layerEventManager.on('mousemove', this.fileId, this.layerOnMouseMoveBinded);
            }

            const visibleSegmentIds = state.segments.features
                .filter(
                    ({ properties }) =>
                        !isSegmentHidden(
                            state,
                            properties.routeId ?? properties.trackId!,
                            properties.segmentId
                        )
                )
                .map(({ properties }) => properties.segmentId);
            const segmentFilter: FilterSpecification = [
                'in',
                ['get', 'segmentId'],
                ['literal', visibleSegmentIds],
            ];

            _map.setFilter(this.fileId, segmentFilter, { validate: false });

            if (get(directionMarkers)) {
                if (!_map.getLayer(this.fileId + '-direction')) {
                    _map.addLayer(
                        {
                            id: this.fileId + '-direction',
                            type: 'symbol',
                            source: this.fileId,
                            layout: {
                                'text-field': '»',
                                'text-offset': [0, -0.1],
                                'text-keep-upright': false,
                                'text-max-angle': 361,
                                'text-allow-overlap': true,
                                'text-font': ['Noto Sans Bold'],
                                'symbol-placement': 'line',
                                'symbol-spacing': 20,
                            },
                            paint: {
                                'text-color': 'white',
                                'text-halo-width': 0.2,
                                'text-halo-color': 'white',
                            },
                        },
                        ANCHOR_LAYER_KEY.directionMarkers
                    );
                }

                _map.setFilter(this.fileId + '-direction', segmentFilter, { validate: false });
            } else {
                if (_map.getLayer(this.fileId + '-direction')) {
                    _map.removeLayer(this.fileId + '-direction');
                }
            }

            const waypointSource = _map.getSource(this.fileId + '-waypoints') as
                | GeoJSONSource
                | undefined;
            this.currentWaypointData = this.getWaypointsGeoJSON();
            if (waypointSource) {
                waypointSource.setData(this.currentWaypointData);
            } else {
                _map.addSource(this.fileId + '-waypoints', {
                    type: 'geojson',
                    data: this.currentWaypointData,
                    promoteId: 'waypointIndex',
                });
            }

            if (!_map.getLayer(this.fileId + '-waypoints')) {
                _map.addLayer(
                    {
                        id: this.fileId + '-waypoints',
                        type: 'symbol',
                        source: this.fileId + '-waypoints',
                        layout: {
                            'icon-image': ['get', 'icon'],
                            'icon-size': WAYPOINT_MARKER_SIZE / 100,
                            'icon-anchor': 'bottom',
                            'icon-padding': 0,
                            'icon-allow-overlap': true,
                        },
                    },
                    ANCHOR_LAYER_KEY.waypoints
                );

                layerEventManager.on(
                    'mouseenter',
                    this.fileId + '-waypoints',
                    this.waypointLayerOnMouseEnterBinded
                );
                layerEventManager.on(
                    'mouseleave',
                    this.fileId + '-waypoints',
                    this.waypointLayerOnMouseLeaveBinded
                );
                layerEventManager.on(
                    'click',
                    this.fileId + '-waypoints',
                    this.waypointLayerOnClickBinded
                );
                layerEventManager.on(
                    'mousedown',
                    this.fileId + '-waypoints',
                    this.waypointLayerOnMouseDownBinded
                );
                layerEventManager.on(
                    'touchstart',
                    this.fileId + '-waypoints',
                    this.waypointLayerOnTouchStartBinded
                );
            }

            const visibleWaypoints = state.waypoints.features
                .filter(({ properties }) => !isWaypointHidden(state, properties.waypointId))
                .map(({ properties }) => properties.index);

            _map.setFilter(
                this.fileId + '-waypoints',
                ['in', ['get', 'waypointIndex'], ['literal', visibleWaypoints]],
                { validate: false }
            );
        } catch {
            // No reliable way to check if the map is ready to add sources and layers
            return;
        }
    }

    remove() {
        const _map = get(map);

        if (_map) {
            _map.off('style.load', this.updateBinded);
        }

        const layerEventManager = map.layerEventManager;
        if (layerEventManager) {
            layerEventManager.off('click', this.fileId, this.layerOnClickBinded);
            layerEventManager.off('contextmenu', this.fileId, this.layerOnContextMenuBinded);
            layerEventManager.off('mouseenter', this.fileId, this.layerOnMouseEnterBinded);
            layerEventManager.off('mouseleave', this.fileId, this.layerOnMouseLeaveBinded);
            layerEventManager.off('mousemove', this.fileId, this.layerOnMouseMoveBinded);

            layerEventManager.off(
                'mouseenter',
                this.fileId + '-waypoints',
                this.waypointLayerOnMouseEnterBinded
            );
            layerEventManager.off(
                'mouseleave',
                this.fileId + '-waypoints',
                this.waypointLayerOnMouseLeaveBinded
            );
            layerEventManager.off(
                'click',
                this.fileId + '-waypoints',
                this.waypointLayerOnClickBinded
            );
            layerEventManager.off(
                'mousedown',
                this.fileId + '-waypoints',
                this.waypointLayerOnMouseDownBinded
            );
            layerEventManager.off(
                'touchstart',
                this.fileId + '-waypoints',
                this.waypointLayerOnTouchStartBinded
            );
        }

        if (_map) {
            if (_map.getLayer(this.fileId + '-direction')) {
                _map.removeLayer(this.fileId + '-direction');
            }
            if (_map.getLayer(this.fileId)) {
                _map.removeLayer(this.fileId);
            }
            if (_map.getSource(this.fileId)) {
                _map.removeSource(this.fileId);
            }
            if (_map.getLayer(this.fileId + '-waypoints')) {
                _map.removeLayer(this.fileId + '-waypoints');
            }
            if (_map.getSource(this.fileId + '-waypoints')) {
                _map.removeSource(this.fileId + '-waypoints');
            }
        }

        this.unsubscribe.forEach((unsubscribe) => unsubscribe());
    }

    moveToFront() {
        const _map = get(map);
        if (!_map) {
            return;
        }
        if (_map.getLayer(this.fileId)) {
            _map.moveLayer(this.fileId, ANCHOR_LAYER_KEY.tracks);
        }
        if (_map.getLayer(this.fileId + '-waypoints')) {
            _map.moveLayer(this.fileId + '-waypoints', ANCHOR_LAYER_KEY.waypoints);
        }
        if (_map.getLayer(this.fileId + '-direction')) {
            _map.moveLayer(this.fileId + '-direction', ANCHOR_LAYER_KEY.directionMarkers);
        }
    }

    layerOnMouseEnter(e: MapLayerMouseEvent) {
        if (
            get(currentTool) === Tool.SCISSORS &&
            isCovered(this.selectionState, this.segmentNode(e.features![0].properties))
        ) {
            mapCursor.notify(MapCursorState.SCISSORS, true);
        } else {
            mapCursor.notify(MapCursorState.LAYER_HOVER, true);
        }
    }

    layerOnMouseLeave() {
        mapCursor.notify(MapCursorState.SCISSORS, false);
        mapCursor.notify(MapCursorState.LAYER_HOVER, false);
        this.stopHoveringTrackpoint();
    }

    layerOnMouseMove(e: MapLayerMouseEvent) {
        // these tools act on the track under the pointer, and show it themselves
        const tool = get(currentTool);
        const index =
            tool === Tool.ROUTING || tool === Tool.SCISSORS
                ? undefined
                : this.selectedTrackpointAt(e);
        if (index === undefined) {
            this.stopHoveringTrackpoint();
        } else {
            this.hoversTrackpoint = true;
            hoveredTrackpoint.set(index);
        }
    }

    stopHoveringTrackpoint() {
        if (this.hoversTrackpoint) {
            this.hoversTrackpoint = false;
            hoveredTrackpoint.set(null);
        }
    }

    /**
     * The trackpoint of the statistics of the selection that is the closest to the pointer, in the
     * first segment under it that is part of the selection.
     */
    selectedTrackpointAt(e: MapLayerMouseEvent): number | undefined {
        const statistics = get(engine.statistics);
        if (!statistics.segments) {
            return undefined;
        }
        const { starts, ids } = statistics.segments;
        for (const { properties } of e.features!) {
            const segment = ids.indexOf(properties.segmentId);
            if (segment >= 0) {
                const end = segment + 1 < starts.length ? starts[segment + 1] : statistics.length;
                return closestPointIndexIn(
                    statistics.lng,
                    statistics.lat,
                    starts[segment],
                    end,
                    e.lngLat
                );
            }
        }
        return undefined;
    }

    /** Whether a segment of the selection is under the pointer, in any layer. */
    tapsSelection(e: MapLayerMouseEvent): boolean {
        const ids = get(engine.statistics).segments?.ids;
        if (!ids) {
            return false;
        }
        return (
            get(map)
                ?.queryRenderedFeatures(e.point)
                .some(({ properties }) => ids.includes(properties?.segmentId)) ?? false
        );
    }

    layerOnClick(e: MapLayerMouseEvent) {
        const properties = e.features![0].properties!;
        const { routeId, trackId, segmentId } = properties;
        const selectionType = this.selectionState.type;

        if (
            get(currentTool) === Tool.ROUTING &&
            selectionType !== 'empty' &&
            selectionType !== 'waypoints' &&
            selectionType !== 'waypoint'
        ) {
            return;
        }

        if (
            get(currentTool) === Tool.SCISSORS &&
            isCovered(this.selectionState, this.segmentNode(properties))
        ) {
            if (get(map)?.queryRenderedFeatures(e.point, { layers: ['split-controls'] }).length) {
                // Clicked on split control, ignoring
                return;
            }

            splitAtPoint(segmentId, { lng: e.lngLat.lng, lat: e.lngLat.lat });
            return;
        }

        // without hover (touch screens), tapping the selection shows the trackpoint on the
        // elevation profile, as hovering it does with a mouse, until the map is touched again
        if (get(currentTool) === null && !canHover.current) {
            const index = this.selectedTrackpointAt(e);
            if (index !== undefined) {
                hoveredTrackpoint.set(index);
                return;
            }
            // the layers of the other files under the tap get it too: they leave the selection
            if (this.tapsSelection(e)) {
                return;
            }
        }

        // in the small screen interface, the files tapped with the merge tool, while they are
        // chosen, are added at the end of the list of the files to merge: only the file on top is
        if (get(currentTool) === Tool.MERGE && smallScreen) {
            const top = get(map)
                ?.queryRenderedFeatures(e.point)
                .find(({ properties }) => properties?.segmentId !== undefined);
            if (top?.layer.id === this.fileId && get(mergeStep) === 'files') {
                addToMerge(this.fileId);
            }
            return;
        }

        const mode = e.originalEvent.ctrlKey || e.originalEvent.metaKey ? 'add' : 'replace';
        const { routes, tracks } = get(this.file).structure;
        const segmentCount =
            routes.length + tracks.reduce((count, track) => count + track.segments.length, 0);
        if (get(treeFileView) && segmentCount > 1) {
            // Select inner item
            if (routeId !== undefined) {
                engine.selectRoutes(this.fileId, [routeId], mode);
                return;
            }
            const track = tracks.find((track) => track.id === trackId);
            if (track && track.segments.length > 1) {
                engine.selectSegments(this.fileId, trackId, [segmentId], mode);
            } else {
                engine.selectTracks(this.fileId, [trackId], mode);
            }
        } else {
            engine.select([this.fileId], mode);
        }
    }

    layerOnContextMenu(e: MapLayerMouseEvent) {
        if (e.originalEvent.ctrlKey) {
            this.layerOnClick(e);
        }
    }

    waypointLayerOnMouseEnter(e: MapLayerMouseEvent) {
        if (this.draggedWaypointIndex !== null) {
            return;
        }

        this.showWaypointPopup(e.features![0].properties!.waypointId);

        mapCursor.notify(MapCursorState.WAYPOINT_HOVER, true);
    }

    async showWaypointPopup(waypointId: string) {
        const waypoint = await engine.waypoint(this.fileId, waypointId);
        if (waypoint) {
            waypointPopup?.setItem({ item: waypoint, kind: 'waypoint', fileId: this.fileId });
        }
    }

    waypointLayerOnMouseLeave() {
        mapCursor.notify(MapCursorState.WAYPOINT_HOVER, false);
    }

    waypointLayerOnClick(e: MapLayerMouseEvent) {
        e.preventDefault();

        const { waypointId } = e.features![0].properties!;
        if (get(currentTool) === Tool.WAYPOINT) {
            if (this.selected) {
                if (e.originalEvent.shiftKey) {
                    engine.deleteWaypoint(this.fileId, waypointId);
                } else {
                    engine.selectWaypoints(this.fileId, [waypointId]);
                    selectedWaypoint.set({ fileId: this.fileId, id: waypointId });
                }
            } else {
                if (get(treeFileView)) {
                    engine.selectWaypoints(this.fileId, [waypointId]);
                } else {
                    engine.select([this.fileId]);
                }
                selectedWaypoint.set({ fileId: this.fileId, id: waypointId });
            }
        } else {
            if (get(treeFileView)) {
                const add = e.originalEvent.ctrlKey || e.originalEvent.metaKey;
                engine.selectWaypoints(
                    this.fileId,
                    [waypointId],
                    add && this.selected ? 'add' : 'replace'
                );
            } else {
                if (!this.selected) {
                    engine.select([this.fileId]);
                }
                this.showWaypointPopup(waypointId);
            }
        }
    }

    waypointLayerOnMouseDown(e: MapLayerMouseEvent) {
        if (get(currentTool) !== Tool.WAYPOINT || !this.selected) {
            return;
        }
        const _map = get(map);
        if (!_map) {
            return;
        }

        e.preventDefault();
        _map.dragPan.disable();

        this.draggedWaypointIndex = e.features![0].properties!.waypointIndex;
        this.draggingStartingPosition = e.point;
        waypointPopup?.hide();

        _map.on('mousemove', this.waypointLayerOnMouseMoveBinded);
        _map.once('mouseup', this.waypointLayerOnMouseUpBinded);
    }

    waypointLayerOnTouchStart(e: MapLayerTouchEvent) {
        if (e.points.length !== 1 || get(currentTool) !== Tool.WAYPOINT || !this.selected) {
            return;
        }
        const _map = get(map);
        if (!_map) {
            return;
        }

        this.draggedWaypointIndex = e.features![0].properties!.waypointIndex;
        this.draggingStartingPosition = e.point;
        waypointPopup?.hide();

        e.preventDefault();
        _map.dragPan.disable();

        _map.on('touchmove', this.waypointLayerOnMouseMoveBinded);
        _map.once('touchend', this.waypointLayerOnMouseUpBinded);
    }

    waypointLayerOnMouseMove(e: MapLayerMouseEvent | MapLayerTouchEvent) {
        if (this.draggedWaypointIndex === null || e.point.equals(this.draggingStartingPosition)) {
            return;
        }

        mapCursor.notify(MapCursorState.WAYPOINT_DRAGGING, true);

        (
            this.currentWaypointData!.features[this.draggedWaypointIndex].geometry as GeoJSON.Point
        ).coordinates = [e.lngLat.lng, e.lngLat.lat];

        const waypointSource = get(map)?.getSource(this.fileId + '-waypoints') as
            | GeoJSONSource
            | undefined;
        if (waypointSource) {
            waypointSource.updateData({
                update: [
                    {
                        id: this.draggedWaypointIndex,
                        newGeometry: {
                            type: 'Point',
                            coordinates: [e.lngLat.lng, e.lngLat.lat],
                        },
                    },
                ],
            });
        }
    }

    waypointLayerOnMouseUp(e: MapLayerMouseEvent | MapLayerTouchEvent) {
        mapCursor.notify(MapCursorState.WAYPOINT_DRAGGING, false);

        const _map = get(map);
        if (!_map) {
            return;
        }

        _map.dragPan.enable();

        _map.off('mousemove', this.waypointLayerOnMouseMoveBinded);
        _map.off('touchmove', this.waypointLayerOnMouseMoveBinded);

        if (this.draggedWaypointIndex === null) {
            return;
        }
        if (e.point.equals(this.draggingStartingPosition)) {
            this.draggedWaypointIndex = null;
            return;
        }

        // the dragged waypoint, as it is in the features of the source
        const waypointId =
            this.currentWaypointData?.features[this.draggedWaypointIndex].properties?.waypointId;
        getElevation([
            {
                lat: e.lngLat.lat,
                lng: e.lngLat.lng,
            },
        ]).then(async (ele) => {
            if (this.draggedWaypointIndex === null) {
                return;
            }
            if (waypointId) {
                await engine.moveWaypoint(
                    this.fileId,
                    waypointId,
                    e.lngLat.lng,
                    e.lngLat.lat,
                    ele[0]
                );
            }
            this.draggedWaypointIndex = null;
        });
    }

    getGeoJSON(): GeoJSON.FeatureCollection {
        const state = get(this.file);
        const waypointsSelected = hasSelectionWithin(this.selectionState, {
            type: 'waypoints',
            fileId: this.fileId,
        });

        return {
            type: 'FeatureCollection',
            features: state.segments.features.map((feature) => {
                const properties = {
                    ...feature.properties,
                    opacity: feature.properties.opacity ?? get(defaultOpacity),
                    width: feature.properties.width ?? get(defaultWidth),
                };
                if (
                    isCovered(this.selectionState, this.segmentNode(properties)) ||
                    waypointsSelected
                ) {
                    properties.width = properties.width + 2;
                    properties.opacity = Math.min(1, properties.opacity + 0.1);
                }
                return { ...feature, properties };
            }),
        };
    }

    getWaypointsGeoJSON(): GeoJSON.FeatureCollection {
        return {
            type: 'FeatureCollection',
            features: get(this.file).waypoints.features.map((feature) => ({
                type: 'Feature',
                // copied: the coordinates are changed while a waypoint is dragged
                geometry: { type: 'Point', coordinates: [...feature.geometry.coordinates] },
                properties: {
                    fileId: this.fileId,
                    waypointId: feature.properties.waypointId,
                    waypointIndex: feature.properties.index,
                    icon: `waypoint-${getSymbolKey(feature.properties.sym) ?? 'default'}-${this.layerColor}`,
                },
            })),
        };
    }

    loadIcons() {
        const _map = get(map);
        if (!_map) {
            return;
        }

        const symbols = new Set<string | undefined>();
        get(this.file).waypoints.features.forEach((feature) => {
            symbols.add(getSymbolKey(feature.properties.sym));
        });

        symbols.forEach((symbol) => {
            const iconId = `waypoint-${symbol ?? 'default'}-${this.layerColor}`;
            loadSVGIcon(_map, iconId, getSvgForSymbol(symbol, this.layerColor));
        });
    }
}
