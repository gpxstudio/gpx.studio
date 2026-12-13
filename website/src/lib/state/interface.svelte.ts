import { browser } from '$app/environment';
import { MediaQuery } from 'svelte/reactivity';

// Two things that are not the same: the interface shown, and what the device can do. A tablet can
// show the large screen interface without being able to hover, and a narrow window the small
// screen one with a mouse.

/**
 * Whether the main pointer can hover, like a mouse: not on touch screens, where what hovering shows
 * is shown on a tap. `canHover.current` is reactive, and true on the server.
 */
export const canHover = new MediaQuery('hover: hover', true);

/**
 * Whether the screen is small, and so the small screen interface shown (see `SmallScreen`), whose
 * tools work differently in places: narrow (phones) or low (phones held sideways). Read once, when
 * the page loads: the interface stays the same. False on the server.
 */
export const smallScreen =
    browser && window.matchMedia('(max-width: 767px), (max-height: 499px)').matches;
