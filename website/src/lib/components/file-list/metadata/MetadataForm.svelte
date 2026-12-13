<script lang="ts">
    import { Button } from '$lib/components/ui/button';
    import { Input } from '$lib/components/ui/input';
    import { Textarea } from '$lib/components/ui/textarea';
    import { Label } from '$lib/components/ui/label/index.js';
    import { Checkbox } from '$lib/components/ui/checkbox';
    import { Save } from '@lucide/svelte';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { engine, type FileState } from '$lib/engine';
    import { pathInfo, type FileTreeNode } from '$lib/engine/selection-helpers';
    import { showEngineError } from '$lib/actions/file-actions';

    let {
        fileState,
        node,
        onsave,
        class: className = '',
    }: {
        fileState: FileState;
        node: FileTreeNode;
        /** called before the metadata is changed, to close what shows the form */
        onsave: () => void;
        class?: string;
    } = $props();

    // the route or the track
    let path = $derived(pathInfo(fileState.structure, node));
    let name: string = $derived(
        node.type === 'file' ? fileState.structure.name : (path?.name ?? '')
    );
    let description: string = $derived(
        node.type === 'file' ? (fileState.structure.desc ?? '') : (path?.desc ?? '')
    );

    const { workspace } = engine;

    // the name of the file on the disk, without its extension (the desktop app), which is not the
    // name of the file: it can be renamed with it, which is not undone
    let fileName = $derived.by(() => {
        if (node.type !== 'file') return undefined;
        const path = $workspace?.files[node.fileId]?.path;
        return path
            ?.split(/[\\/]/)
            .pop()
            ?.replace(/\.[^.]*$/, '');
    });
    // asked only when the name is changed, and proposed then
    let renamed = $derived(node.type === 'file' && name !== fileState.structure.name);
    let renameFile = $state(true);

    async function save() {
        // read before the form is closed: its values are lost with it
        const values = { name, description, renamed, renameFile, fileName, node };
        // closes the form now: the change of the file would show it again before it is closed
        onsave();
        // the file on the disk first: nothing is changed if it cannot be renamed (the name of
        // another file, for instance)
        if (
            values.renamed &&
            values.renameFile &&
            values.fileName !== undefined &&
            values.fileName !== values.name &&
            values.node.type === 'file'
        ) {
            if (!(await engine.renameFile(values.node.fileId, values.name))) {
                showEngineError();
                return;
            }
        }
        engine.metadata(values.name, values.description);
    }
</script>

<div class="flex flex-col gap-3 {className}">
    <Label for="name">{i18n._('menu.metadata.name')}</Label>
    <Input bind:value={name} id="name" class="font-semibold h-8" />
    <Label for="description">{i18n._('menu.metadata.description')}</Label>
    <Textarea bind:value={description} id="description" />
    {#if fileName !== undefined && renamed}
        <div class="flex flex-row items-center gap-2">
            <Checkbox id="rename-file" bind:checked={renameFile} class="scale-90" />
            <Label for="rename-file">{i18n._('menu.metadata.rename_file')}</Label>
        </div>
    {/if}
    <Button variant="outline" onclick={save}>
        <Save size="16" />
        {i18n._('menu.metadata.save')}
    </Button>
</div>
