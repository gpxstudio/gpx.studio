import type { Component } from 'svelte';
import { Bike, Footprints, TrainFront, Waves } from '@lucide/svelte';

/** The icon of a routing profile, if it has one. */
export function getRoutingProfileIcon(profile: string): Component | undefined {
    if (profile.includes('bike') || profile.includes('motorcycle')) {
        return Bike;
    } else if (profile.includes('foot')) {
        return Footprints;
    } else if (profile.includes('water')) {
        return Waves;
    } else if (profile.includes('railway')) {
        return TrainFront;
    }
    return undefined;
}
