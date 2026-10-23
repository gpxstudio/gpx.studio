<script lang="ts" module>
    import { get } from 'svelte/store';
    import { engine } from '$lib/engine';
    import { RoutingControls } from './routing-controls';

    let routingControls: RoutingControls | undefined = undefined;

    /** Route from the end of the selection back to its first trackpoint. */
    export function routeBackToStart() {
        const { length, lng, lat } = get(engine.statistics);
        if (length > 0) {
            routingControls?.appendAnchorWithCoordinates({ lng: lng[0], lat: lat[0] });
        }
    }
</script>

<script lang="ts">
    import { Popup } from 'maplibre-gl';
    import { onDestroy, onMount } from 'svelte';
    import { map } from '$lib/components/map/map';
    import { newFileName } from '$lib/actions/file-actions';
    import { mapCursor, MapCursorState } from '$lib/state/map-cursor';
    import RoutingControlPopup from './RoutingControlPopup.svelte';

    // The map interactions of the routing tool, without any UI: it is active while mounted.

    const selection = engine.selection;

    let popupElement: HTMLDivElement | undefined = $state(undefined);
    let popup: Popup | undefined = undefined;

    function createFileWithPoint(e: any) {
        if (get(selection).type === 'empty') {
            // the engine selects the new file, which starts with the trackpoint: one undo step
            engine.newFile(newFileName(), { lng: e.lngLat.lng, lat: e.lngLat.lat });
        }
    }

    onMount(() => {
        if ($map && popupElement) {
            popup = new Popup({
                closeButton: false,
                maxWidth: undefined,
            });
            popup.setDOMContent(popupElement);
            popupElement.classList.remove('hidden');
            routingControls = new RoutingControls(popup, popupElement);

            mapCursor.notify(MapCursorState.TOOL_WITH_CROSSHAIR, true);
            $map.on('click', createFileWithPoint);
        }
    });

    onDestroy(() => {
        if ($map) {
            routingControls?.destroy();
            routingControls = undefined;
            popup?.remove();

            mapCursor.notify(MapCursorState.TOOL_WITH_CROSSHAIR, false);
            $map.off('click', createFileWithPoint);
        }
    });
</script>

<RoutingControlPopup bind:element={popupElement} />
