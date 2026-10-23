<script lang="ts">
    import { currentTool } from '$lib/components/toolbar/tools';
    import ToolPanel from '$lib/components/toolbar/ToolPanel.svelte';
    import * as Card from '$lib/components/ui/card';

    let {
        class: className = '',
    }: {
        class: string;
    } = $props();
</script>

<div
    class="translate-x-1 h-full animate-in fade-in-0 zoom-in-95 slide-in-from-left-2 {className}"
    class:hidden={$currentTool === null}
>
    <div class="rounded-md shadow-md pointer-events-auto">
        <Card.Root class="rounded-md border-none py-2.5">
            <Card.Content class="px-2.5">
                <ToolPanel />
            </Card.Content>
        </Card.Root>
    </div>
</div>

<svelte:window
    on:keydown={(e) => {
        if ($currentTool !== null && e.key === 'Escape') {
            $currentTool = null;
        }
    }}
/>
