<script lang="ts">
    import { Button } from '$lib/components/ui/button';
    import { Input } from '$lib/components/ui/input';
    import { Label } from '$lib/components/ui/label/index.js';
    import { Slider } from '$lib/components/ui/slider';
    import { Save } from '@lucide/svelte';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { settings } from '$lib/state/settings';
    import { engine, type FileState } from '$lib/engine';
    import { normalizeColor } from '$lib/engine/file-colors';
    import { pathInfo, selectedFileIds, type FileTreeNode } from '$lib/engine/selection-helpers';
    import { untrack } from 'svelte';

    let {
        fileState,
        node,
        onsave,
        class: className = '',
    }: {
        fileState: FileState;
        node: FileTreeNode;
        /** called before the style is changed, to close what shows the form */
        onsave: () => void;
        class?: string;
    } = $props();

    const { defaultOpacity, defaultWidth } = settings;
    const { files, selection } = engine;

    let color: string = $state('');
    let opacity: number = $state(0);
    let width: number = $state(0);
    let colorChanged = $state(false);
    let opacityChanged = $state(false);
    let widthChanged = $state(false);

    function setStyleInputs() {
        opacity = $defaultOpacity;
        width = $defaultWidth;
        color = fileState.color;

        const paths = [...fileState.structure.routes, ...fileState.structure.tracks];
        const path = pathInfo(fileState.structure, node);
        if (node.type === 'file') {
            opacity = paths.find((path) => path.opacity !== undefined)?.opacity ?? opacity;
            width = paths.find((path) => path.width !== undefined)?.width ?? width;
        } else if (path) {
            color = path.color !== undefined ? normalizeColor(path.color) : color;
            opacity = path.opacity ?? opacity;
            width = path.width ?? width;
        }

        colorChanged = false;
        opacityChanged = false;
        widthChanged = false;
    }

    // when the form is shown, and again when the selection changes
    $effect(() => {
        if ($selection) {
            untrack(() => setStyleInputs());
        }
    });

    function applyStyle() {
        // read before the form is closed: its values are lost with it
        const style = {
            color: colorChanged ? color : undefined,
            opacity: opacityChanged ? opacity : undefined,
            width: widthChanged ? width : undefined,
        };
        const allFiles = node.type === 'file' && selectedFileIds($selection).length === $files.size;

        // closes the form now: the style changes the file, which would show it again before it is
        // closed
        onsave();

        engine.style(style);

        if (allFiles) {
            if (style.opacity !== undefined) {
                $defaultOpacity = style.opacity;
            }
            if (style.width !== undefined) {
                $defaultWidth = style.width;
            }
        }
    }
</script>

<div class="flex flex-col gap-3 {className}">
    <Label class="flex flex-row gap-2 items-center justify-between">
        {i18n._('menu.style.color')}
        <Input
            bind:value={color}
            type="color"
            class="p-0 h-6 w-40"
            onchange={() => (colorChanged = true)}
        />
    </Label>
    <Label class="flex flex-row gap-2 items-center justify-between">
        {i18n._('menu.style.opacity')}
        <div class="w-40 p-2">
            <Slider
                bind:value={opacity}
                min={0.3}
                max={1}
                step={0.1}
                onValueChange={() => (opacityChanged = true)}
                type="single"
            />
        </div>
    </Label>
    <Label class="flex flex-row gap-2 items-center justify-between">
        {i18n._('menu.style.width')}
        <div class="w-40 p-2">
            <Slider
                bind:value={width}
                id="width"
                min={1}
                max={10}
                step={1}
                onValueChange={() => (widthChanged = true)}
                type="single"
            />
        </div>
    </Label>
    <Button
        variant="outline"
        disabled={!colorChanged && !opacityChanged && !widthChanged}
        onclick={applyStyle}
    >
        <Save size="16" />
        {i18n._('menu.metadata.save')}
    </Button>
</div>
