<script lang="ts">
    import DocsContainer from '$lib/components/docs/DocsContainer.svelte';
    import type { Component } from 'svelte';

    let { data }: { data: { downloadModule: { default: Component } } } = $props();
</script>

<div class="grow flex flex-col items-center p-12">
    <div class="w-full max-w-5xl">
        <DocsContainer module={data.downloadModule.default} />
    </div>
</div>
