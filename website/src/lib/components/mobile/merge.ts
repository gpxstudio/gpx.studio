import { engine } from '$lib/engine';
import { get, writable } from 'svelte/store';

// The merge tool of small screens has two pages: the files to merge, in the order they are merged
// in, then the options and the merge itself.
export const mergeStep = writable<'files' | 'options'>('files');

/**
 * Adds a file to the files to merge: at the end of the list, which is in the order of the files, so
 * the file is moved after the last selected one if it is before it.
 */
export async function addToMerge(fileId: string) {
    const selected = get(engine.selection);
    const selectedIds = selected.type === 'file' ? selected.fileIds : [];
    if (selectedIds.includes(fileId)) {
        return;
    }
    const order = get(engine.order);
    const last = order.findLastIndex((id) => selectedIds.includes(id));
    if (last > order.indexOf(fileId)) {
        // its place among the other files: after the last selected one
        const others = order.filter((id) => id !== fileId);
        await engine.reorder([fileId], others.indexOf(order[last]) + 1);
    }
    engine.select([fileId], 'add');
}
