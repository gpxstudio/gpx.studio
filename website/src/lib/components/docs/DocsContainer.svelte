<script lang="ts">
    import type { Component } from 'svelte';

    let { module: Module }: { module: Component } = $props();
</script>

<div class="markdown flex flex-col gap-3">
    <Module />
</div>

<style lang="postcss">
    @reference "../../../app.css";

    :global(.markdown) {
        @apply text-muted-foreground;
    }

    :global(.markdown h1) {
        @apply text-foreground;
        @apply text-3xl;
        @apply font-semibold;
        @apply mb-3;
    }

    :global(.markdown h2) {
        @apply text-foreground;
        @apply text-2xl;
        @apply font-semibold;
        @apply pt-3;
    }

    :global(.markdown h3) {
        @apply text-foreground;
        @apply text-lg;
        @apply font-semibold;
        @apply pt-1.5;
    }

    :global(.markdown p > button, .markdown li > button) {
        @apply border;
        @apply rounded-md;
        @apply px-1;
    }

    :global(.markdown > a) {
        @apply text-link;
        @apply hover:underline;
        @apply contents;
    }

    :global(.markdown p > a) {
        @apply text-link;
        @apply hover:underline;
    }

    :global(.markdown li > a) {
        @apply text-link;
        @apply hover:underline;
    }

    :global(.markdown td > a) {
        @apply text-link;
        @apply hover:underline;
        @apply break-all;
    }

    :global(.markdown th, .markdown td) {
        @apply px-3;
        @apply py-2;
        @apply text-left;
    }

    :global(.markdown td) {
        @apply border-t;
    }

    :global(.markdown th) {
        @apply text-foreground;
        @apply font-semibold;
    }

    :global(.markdown kbd) {
        @apply p-1;
        @apply rounded-md;
        @apply border;
    }

    :global(.markdown ul) {
        @apply list-disc;
        @apply pl-4;
    }

    :global(.markdown ol) {
        @apply list-decimal;
        @apply pl-4;
    }

    :global(.markdown li) {
        @apply mt-1;
        @apply first:mt-0;
    }

    :global(.markdown hr) {
        @apply my-5;
    }
</style>
