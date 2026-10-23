<script lang="ts">
    import ToolbarItem from '$lib/components/toolbar/ToolbarItem.svelte';
    import ToolbarItemMenu from '$lib/components/toolbar/ToolbarItemMenu.svelte';
    import { tools } from '$lib/components/toolbar/tools';
    import { i18n } from '$lib/i18n/i18n.svelte';

    let props: {
        class?: string;
    } = $props();
</script>

<div class="flex flex-row w-full items-center pr-12">
    <div
        class="h-fit flex flex-col p-1 gap-1.5 bg-background rounded-r-md pointer-events-auto shadow-md {props.class ??
            ''}"
    >
        {#each tools as { tool, icon: Icon, label } (tool)}
            <ToolbarItem itemTool={tool} label={i18n._(label)}>
                <Icon size="18" class="size-4.5" />
            </ToolbarItem>
        {/each}
    </div>
    <ToolbarItemMenu class={props.class ?? ''} />
</div>
