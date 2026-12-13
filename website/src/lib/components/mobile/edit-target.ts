import type { Selection } from 'gpx-wasm';
import type { FileTreeNode } from '$lib/engine/selection-helpers';

/**
 * The node whose metadata or style is edited, as in the file tree of large screens: a single
 * selected file, route or track for the metadata, the first selected one for the style (which
 * applies to the whole selection).
 */
export function editTarget(selection: Selection, kind: 'metadata' | 'style'): FileTreeNode | null {
    switch (selection.type) {
        case 'file':
            if (kind === 'metadata' && selection.fileIds.length !== 1) return null;
            return selection.fileIds.length > 0
                ? { type: 'file', fileId: selection.fileIds[0] }
                : null;
        case 'route':
            if (kind === 'metadata' && selection.routeIds.length !== 1) return null;
            return selection.routeIds.length > 0
                ? { type: 'route', fileId: selection.fileId, routeId: selection.routeIds[0] }
                : null;
        case 'track':
            if (kind === 'metadata' && selection.trackIds.length !== 1) return null;
            return selection.trackIds.length > 0
                ? { type: 'track', fileId: selection.fileId, trackId: selection.trackIds[0] }
                : null;
        default:
            return null;
    }
}
