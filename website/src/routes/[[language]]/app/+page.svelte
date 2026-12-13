<script lang="ts">
    import * as AlertDialog from '$lib/components/ui/alert-dialog';
    import { i18n } from '$lib/i18n/i18n.svelte';
    import { settings } from '$lib/state/settings';
    import { loadFiles } from '$lib/actions/file-actions';
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { get } from 'svelte/store';
    import { getURLForLanguage } from '$lib/utils';
    import { inDesktopApp } from '$lib/engine/backend';
    import { openLinksInBrowser } from '$lib/desktop/links';
    import { engine } from '$lib/engine';
    import { boundsManager } from '$lib/state/bounds';
    import { getURLForGoogleDriveFile } from '$lib/components/embedding/embedding';
    import LargeScreen from '$lib/components/LargeScreen.svelte';
    import SmallScreen from '$lib/components/SmallScreen.svelte';
    import { resolve } from '$app/paths';
    import { smallScreen } from '$lib/state/interface.svelte';

    const outdated = engine.outdated;

    // the language of the page, which is in its address (none for English)
    let language = $derived(page.params.language ?? 'en');
    // whether the language that was chosen last was gone back to (the desktop app)
    let languageRestored = $state(false);

    $effect(() => {
        if (languageRestored) {
            settings.language.set(language);
        }
    });

    // the interface depends on the size of the screen, which the page, prerendered, does not know:
    // it is shown once in the browser
    let mounted = $state(false);

    onMount(async () => {
        mounted = true;
        // files that the system opens with the app while it runs
        engine.onFilesOpened((ids) => boundsManager.fitBoundsOnLoad(ids));
        settings.connect(await engine.openStorage());

        if (inDesktopApp()) {
            openLinksInBrowser();
            // the window of the desktop app always opens the same page, in English: it goes to the
            // language that was chosen last
            const saved = get(settings.language);
            if (saved !== undefined && saved !== language) {
                await goto(
                    resolve(
                        `${getURLForLanguage(saved, page.url.pathname)}${page.url.search}${page.url.hash}`
                    ),
                    { replaceState: true }
                );
            }
            languageRestored = true;
            // in its own chunk, as the website does not need it
            import('$lib/desktop/updates').then(({ checkForUpdates }) => checkForUpdates());
        }

        let files: string[] = JSON.parse(page.url.searchParams.get('files') || '[]');
        let ids: string[] = JSON.parse(page.url.searchParams.get('ids') || '[]');
        let urls: string[] = files.concat(ids.map(getURLForGoogleDriveFile));

        if (urls.length > 0) {
            let downloads: Promise<File | null>[] = [];
            urls.forEach((url) => {
                downloads.push(
                    fetch(url)
                        .then((response) => response.blob())
                        .then((blob) => new File([blob], url.split('/').pop() ?? ''))
                );
            });

            Promise.all(downloads).then((files) => {
                loadFiles(files.filter((file) => file !== null));
            });
        }
    });
</script>

<div class="fixed mt-[100%] -z-10 text-transparent">
    <h1>{i18n._('metadata.home_title')} — {i18n._('metadata.app_title')}</h1>
    <p>{i18n._('metadata.description')}</p>
    <h2>{i18n._('toolbar.routing.tooltip')}</h2>
    <p>{i18n._('toolbar.routing.help_no_file')}</p>
    <p>{i18n._('toolbar.routing.help')}</p>
    <h3>{i18n._('toolbar.routing.reverse.button')}</h3>
    <p>{i18n._('toolbar.routing.reverse.tooltip')}</p>
    <h3>{i18n._('toolbar.routing.route_back_to_start.button')}</h3>
    <p>{i18n._('toolbar.routing.route_back_to_start.tooltip')}</p>
    <h3>{i18n._('toolbar.routing.round_trip.button')}</h3>
    <p>{i18n._('toolbar.routing.round_trip.tooltip')}</p>
    <h3>{i18n._('toolbar.routing.start_loop_here')}</h3>
    <h2>{i18n._('toolbar.scissors.tooltip')}</h2>
    <p>{i18n._('toolbar.scissors.help')}</p>
    <h2>{i18n._('toolbar.time.tooltip')}</h2>
    <p>{i18n._('toolbar.time.help')}</p>
    <h2>{i18n._('toolbar.merge.tooltip')}</h2>
    <h3>{i18n._('toolbar.merge.merge_traces')}</h3>
    <p>{i18n._('toolbar.merge.help_merge_traces')}</p>
    <h3>{i18n._('toolbar.merge.merge_contents')}</h3>
    <p>{i18n._('toolbar.merge.help_merge_contents')}</p>
    <h2>{i18n._('toolbar.elevation.button')}</h2>
    <p>{i18n._('toolbar.elevation.help')}</p>
    <h2>{i18n._('toolbar.waypoint.tooltip')}</h2>
    <p>{i18n._('toolbar.waypoint.help')}</p>
    <h2>{i18n._('toolbar.reduce.tooltip')}</h2>
    <p>{i18n._('toolbar.reduce.help')}</p>
    <h2>{i18n._('toolbar.clean.tooltip')}</h2>
    <p>{i18n._('toolbar.clean.help')}</p>
    <h2>
        {i18n._('gpx.files')}, {i18n._('gpx.tracks')}, {i18n._('gpx.segments')}, {i18n._(
            'gpx.waypoints'
        )}
    </h2>
</div>

{#if mounted}
    {#if smallScreen}
        <SmallScreen />
    {:else}
        <LargeScreen />
    {/if}
{/if}

<AlertDialog.Root open={$outdated}>
    <AlertDialog.Content escapeKeydownBehavior="ignore" interactOutsideBehavior="ignore">
        <AlertDialog.Header>
            <AlertDialog.Title>{i18n._('outdated.title')}</AlertDialog.Title>
            <AlertDialog.Description>{i18n._('outdated.description')}</AlertDialog.Description>
        </AlertDialog.Header>
        <AlertDialog.Footer>
            <AlertDialog.Action onclick={() => location.reload()}>
                {i18n._('outdated.reload')}
            </AlertDialog.Action>
        </AlertDialog.Footer>
    </AlertDialog.Content>
</AlertDialog.Root>

<style lang="postcss">
    @reference "tailwindcss";

    div :global(.toaster.group) {
        @apply absolute;
        @apply right-2;
        --offset: 50px !important;
    }
</style>
