// Which imagery each tile of the open satellite basemap is made of, from saved tiles of the
// tileset of the countries.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import * as maplibregl from 'maplibre-gl';
import {
    attributionsOf,
    fallbackNeeded,
    planTile,
    trackOpenSatelliteAttribution,
    useCommercialFallback,
    type CountryTiles,
} from './open-satellite';

const fixtures = new URL('../../../test/fixtures/satellite-countries/', import.meta.url);

/**
 * The saved tiles, none where there is no file (at sea), and the ones that were asked for. The
 * tiles of the countries were taken from the tileset with ../country-tileset/build.sh.
 */
function savedTiles() {
    const asked: string[] = [];
    const tiles: CountryTiles = async (z, x, y) => {
        asked.push(`${z}/${x}/${y}`);
        try {
            return new Uint8Array(readFileSync(new URL(`${z}-${x}-${y}.mvt`, fixtures))).buffer;
        } catch {
            return null;
        }
    };
    return { asked, tiles };
}

function tile(lon: number, lat: number, z: number): [number, number, number] {
    const n = 2 ** z;
    const sin = Math.sin((lat * Math.PI) / 180);
    return [
        z,
        Math.floor(((lon + 180) / 360) * n),
        Math.floor((0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n),
    ];
}

async function plan([z, x, y]: [number, number, number], tiles: CountryTiles) {
    const { parts, fallback, world } = await planTile(z, x, y, tiles);
    return { parts: parts.map((p) => `${p.source.id}:${p.relation}`).sort(), fallback, world };
}

describe('planTile', () => {
    it('takes every tile up to zoom 12 from the imagery of the whole world', async () => {
        const { asked, tiles } = savedTiles();
        assert.deepEqual(await plan(tile(2.35, 48.85, 12), tiles), {
            parts: [],
            fallback: false,
            world: 'all',
        });
        assert.deepEqual(asked, []);
    });

    it('takes a tile of land far from every country from the fallback', async () => {
        const { tiles } = savedTiles();
        // London
        assert.deepEqual(await plan(tile(-0.12, 51.5, 14), tiles), {
            parts: [],
            fallback: true,
            world: 'none',
        });
    });

    it('takes a tile far from land from the imagery of the whole world, without asking for countries', async () => {
        const { asked, tiles } = savedTiles();
        // the Atlantic
        assert.deepEqual(await plan(tile(-30, 40, 13), tiles), {
            parts: [],
            fallback: false,
            world: 'all',
        });
        assert.deepEqual(asked, []);
    });

    it('takes a tile from the fallback while the tileset cannot be reached, and asks again', async () => {
        let asked = 0;
        const unreachable: CountryTiles = async () => {
            asked++;
            throw new Error('offline');
        };
        // Bern, which no other test asks for
        const bern = tile(7.45, 46.95, 14);
        const offline = { parts: [], fallback: true, world: 'none' };
        assert.deepEqual(await plan(bern, unreachable), offline);
        assert.deepEqual(await plan(bern, unreachable), offline);
        assert.equal(asked, 2);
    });

    it('takes a tile of the countries at sea, without land, as sea', async () => {
        // off Cape Hangklip, in False Bay: the tile has the waters of South Africa, and no land
        const { tiles } = savedTiles();
        const sea = { parts: [], fallback: false, world: 'all' };
        assert.deepEqual(await plan(tile(18.7976, -34.3525, 14), tiles), sea);
        assert.deepEqual(await plan(tile(18.7097, -34.3525, 14), tiles), sea);
    });

    it('takes a tile inside a country from its agency alone', async () => {
        const { tiles } = savedTiles();
        assert.deepEqual(await plan(tile(2.35, 48.85, 15), tiles), {
            parts: ['FR:full'],
            fallback: false,
            world: 'none',
        });
    });

    it('puts the countries of a border tile together, over the fallback where none is', async () => {
        const { tiles } = savedTiles();
        // Basel: France, Switzerland and Baden-Württemberg, which is not in the patchwork
        assert.deepEqual(await plan([13, 4268, 2861], tiles), {
            parts: ['CH:partial', 'FR:partial'],
            fallback: true,
            world: 'none',
        });
        // only Baden-Württemberg
        assert.deepEqual(await plan([13, 4269, 2860], tiles), {
            parts: [],
            fallback: true,
            world: 'none',
        });
    });

    it('needs no fallback where the countries cover the tile between them', async () => {
        const { tiles } = savedTiles();
        // Wattrelos: France and Belgium
        assert.deepEqual(await plan([13, 4166, 2750], tiles), {
            parts: ['BE:partial', 'FR:partial'],
            fallback: false,
            world: 'none',
        });
        // Baarle, with its enclaves of Belgium and the Netherlands
        assert.deepEqual(await plan([13, 4208, 2726], tiles), {
            parts: ['BE:partial', 'NL:partial'],
            fallback: false,
            world: 'none',
        });
        // Elvas and Badajoz, on the border of Portugal and Spain
        assert.deepEqual(await plan([13, 3935, 3135], tiles), {
            parts: ['ES:partial', 'PT:partial'],
            fallback: false,
            world: 'none',
        });
    });

    it('takes a country from its agency next to one without open imagery', async () => {
        const { tiles } = savedTiles();
        // Ulm, in Baden-Württemberg, and Neu-Ulm, in Bavaria
        assert.deepEqual(await plan(tile(9.99, 48.39, 13), tiles), {
            parts: ['DE-BY:partial'],
            fallback: true,
            world: 'none',
        });
    });

    it('takes the states of Germany from their own agencies', async () => {
        const { tiles } = savedTiles();
        // Neu-Ulm
        assert.deepEqual(await plan(tile(10.01, 48.38, 16), tiles), {
            parts: ['DE-BY:full'],
            fallback: false,
            world: 'none',
        });
        // Padborg, with Schleswig-Holstein to the south
        assert.deepEqual(await plan([13, 4309, 2597], tiles), {
            parts: ['DE-SH:partial', 'DK:partial'],
            fallback: false,
            world: 'none',
        });
    });

    it('takes Slovenia, Slovakia and Estonia from their agencies', async () => {
        const { tiles } = savedTiles();
        // Ljubljana
        assert.deepEqual(await plan(tile(14.506, 46.051, 16), tiles), {
            parts: ['SI:full'],
            fallback: false,
            world: 'none',
        });
        // Bad Radkersburg and Gornja Radgona, on the border of Austria and Slovenia
        assert.deepEqual(await plan(tile(15.99, 46.685, 13), tiles), {
            parts: ['AT:partial', 'SI:partial'],
            fallback: false,
            world: 'none',
        });
        // Bratislava, on the border of Austria
        assert.deepEqual(await plan(tile(17.05, 48.14, 13), tiles), {
            parts: ['AT:partial', 'SK:partial'],
            fallback: false,
            world: 'none',
        });
        // Valga, with Latvia, which is not in the patchwork, to the south
        assert.deepEqual(await plan(tile(26.03, 57.777, 13), tiles), {
            parts: ['EE:partial'],
            fallback: true,
            world: 'none',
        });
    });

    it('takes Liechtenstein from the agency of Switzerland, with it as one', async () => {
        const { tiles } = savedTiles();
        // Vaduz
        assert.deepEqual(await plan(tile(9.5215, 47.141, 16), tiles), {
            parts: ['LI:full'],
            fallback: false,
            world: 'none',
        });
        // the Rhine, on the border of Switzerland
        const { parts, fallback } = await planTile(...tile(9.51, 47.141, 14), tiles);
        assert.deepEqual(
            parts.map((part) => part.relation),
            ['full']
        );
        assert.equal(fallback, false);
        // near Schaanwald, on the border of Austria
        const border = await plan([14, 8628, 5748], tiles);
        assert.deepEqual(border, {
            parts: ['AT:partial', 'LI:partial'],
            fallback: false,
            world: 'none',
        });
    });

    it('takes Monaco from the agency of France, with it as one', async () => {
        const { tiles } = savedTiles();
        // the Casino
        assert.deepEqual(await plan(tile(7.4281, 43.7392, 18), tiles), {
            parts: ['MC:full'],
            fallback: false,
            world: 'none',
        });
        // La Condamine, on the border of France
        const { parts, fallback } = await planTile(...tile(7.4165, 43.7365, 17), tiles);
        assert.deepEqual(
            parts.map((part) => part.relation),
            ['full']
        );
        assert.equal(fallback, false);
    });

    it('takes Madeira from its own agency, and leaves the land of the Azores to the fallback', async () => {
        const { tiles } = savedTiles();
        // Funchal
        assert.deepEqual(await plan(tile(-16.91, 32.65, 16), tiles), {
            parts: ['PT-30:full'],
            fallback: false,
            world: 'none',
        });
        // Ponta Delgada, with the imagery of the whole world at sea
        assert.deepEqual(await plan(tile(-25.67, 37.74, 15), tiles), {
            parts: [],
            fallback: true,
            world: 'sea',
        });
    });

    it('takes the regions of Italy with imagery of the same year as one', async () => {
        const { tiles } = savedTiles();
        const years = async (...at: [number, number, number]) => {
            const [z, x, y] = tile(...at);
            const { parts, fallback } = await planTile(z, x, y, tiles);
            return {
                parts: parts
                    .map((p) => `${p.source.url(z, x, y).match(/AgEA_(\d+)/)?.[1]}:${p.relation}`)
                    .sort(),
                fallback,
            };
        };
        // Orte, in Lazio, and the Umbrian side of the Tiber
        assert.deepEqual(await years(12.386, 42.46, 13), { parts: ['2023:full'], fallback: false });
        // the Vatican and Rome
        assert.deepEqual(await years(12.4534, 41.9022, 14), {
            parts: ['2023:full'],
            fallback: false,
        });
        // Piacenza, in Emilia-Romagna, and Lombardy, north of the Po
        assert.deepEqual(await years(9.69, 45.06, 13), {
            parts: ['2023:partial', '2024:partial'],
            fallback: false,
        });
    });

    it('takes Basilicata from its agency above the last zoom level of its imagery', async () => {
        const { tiles } = savedTiles();
        // Potenza
        assert.deepEqual(await plan(tile(15.805, 40.64, 18), tiles), {
            parts: ['IT-77:full'],
            fallback: false,
            world: 'none',
        });
        // on the border of Campania, whose imagery is closer: as one only up to there
        const border = [15.53345, 40.57318] as const;
        const { parts } = await planTile(...tile(...border, 16), tiles);
        assert.deepEqual(
            parts.map((part) => part.relation),
            ['full']
        );
        assert.deepEqual(await plan(tile(...border, 17), tiles), {
            parts: ['IT-72:partial', 'IT-77:partial'],
            fallback: false,
            world: 'none',
        });
    });

    it('takes New Zealand from its agency, on both sides of the 180th meridian', async () => {
        const { tiles } = savedTiles();
        // New Plymouth, inland and on the coast, with the imagery of the whole world at sea
        assert.deepEqual(await plan(tile(174.07, -39.08, 15), tiles), {
            parts: ['NZ:full'],
            fallback: false,
            world: 'none',
        });
        assert.deepEqual(await plan(tile(174.07, -39.055, 15), tiles), {
            parts: ['NZ:partial'],
            fallback: false,
            world: 'all',
        });
        // the Chatham Islands
        assert.deepEqual(await plan(tile(-176.5, -43.95, 13), tiles), {
            parts: ['NZ:full'],
            fallback: false,
            world: 'none',
        });
    });

    it('takes Japan from its agency', async () => {
        const { tiles } = savedTiles();
        // Matsumoto
        assert.deepEqual(await plan(tile(137.97, 36.235, 13), tiles), {
            parts: ['JP:full'],
            fallback: false,
            world: 'none',
        });
        // the Shiretoko peninsula, with the imagery of the whole world at sea
        assert.deepEqual(await plan(tile(145.19, 44.02, 14), tiles), {
            parts: ['JP:partial'],
            fallback: false,
            world: 'all',
        });
    });

    it('takes Taiwan from its agency, without the islands that have no imagery', async () => {
        const { tiles } = savedTiles();
        // Yushan
        assert.deepEqual(await plan(tile(120.957, 23.47, 14), tiles), {
            parts: ['TW:full'],
            fallback: false,
            world: 'none',
        });
        // Kinmen, with the imagery of the whole world at sea
        assert.deepEqual(await plan(tile(118.29, 24.43, 13), tiles), {
            parts: ['TW:partial'],
            fallback: false,
            world: 'all',
        });
        // Matsu, from the fallback on land only
        assert.deepEqual(await plan(tile(119.93, 26.155, 14), tiles), {
            parts: [],
            fallback: true,
            world: 'sea',
        });
    });

    it('takes South Africa from its agency, without Lesotho', async () => {
        const { tiles } = savedTiles();
        // Cape Town, and its coast with the imagery of the whole world at sea
        assert.deepEqual(await plan(tile(18.425, -33.93, 16), tiles), {
            parts: ['ZA:full'],
            fallback: false,
            world: 'none',
        });
        assert.deepEqual(await plan(tile(18.38, -33.915, 14), tiles), {
            parts: ['ZA:partial'],
            fallback: false,
            world: 'all',
        });
        // Maseru, in Lesotho, at the border
        assert.deepEqual(await plan(tile(27.48, -29.31, 16), tiles), {
            parts: [],
            fallback: true,
            world: 'none',
        });
    });

    it('takes the states of the United States with the same imagery as one', async () => {
        const { tiles } = savedTiles();
        // Kansas City, in Kansas and Missouri, both from the NAIP
        const { parts, fallback } = await planTile(...tile(-94.6075, 39.11, 13), tiles);
        assert.deepEqual(
            parts.map((part) => part.relation),
            ['full']
        );
        assert.equal(fallback, false);
    });

    it('takes other states from their own agencies', async () => {
        const { tiles } = savedTiles();
        // Washington DC
        assert.deepEqual(await plan(tile(-77.036, 38.897, 16), tiles), {
            parts: ['US-DC:full'],
            fallback: false,
            world: 'none',
        });
        // Portland, and the Columbia, with Washington to the north
        assert.deepEqual(await plan(tile(-122.68, 45.59, 16), tiles), {
            parts: ['US-OR:full'],
            fallback: false,
            world: 'none',
        });
        assert.deepEqual(await plan([13, 1305, 2927], tiles), {
            parts: ['US-OR:partial', 'US-WA:partial'],
            fallback: false,
            world: 'none',
        });
    });

    it('takes the states missing from the server of the USDA from that of GeoPlatform', async () => {
        const { tiles } = savedTiles();
        // Honolulu, with the imagery of the whole world at sea
        const honolulu = tile(-157.858, 21.307, 16);
        assert.deepEqual(await plan(honolulu, tiles), {
            parts: ['US-HI:full'],
            fallback: false,
            world: 'none',
        });
        const [part] = (await planTile(...honolulu, tiles)).parts;
        assert.match(part.source.url(...honolulu), /^https:\/\/imagery\.geoplatform\.gov\//);
        assert.deepEqual(await plan(tile(-157.87, 21.29, 13), tiles), {
            parts: ['US-HI:partial'],
            fallback: false,
            world: 'all',
        });
        // Four Corners, with Arizona and Colorado from there, and New Mexico and Utah from the USDA
        const { parts, fallback } = await planTile(...tile(-109.0452, 36.999, 14), tiles);
        assert.deepEqual(
            parts.map((p) => p.relation),
            ['partial', 'partial']
        );
        assert.equal(fallback, false);
    });

    it('asks for a tile of the countries once for all the tiles of imagery inside it', async () => {
        const { asked, tiles } = savedTiles();
        // around Lausanne, which no other test asks for
        const [, x, y] = tile(6.63, 46.52, 12);
        for (let dx = 0; dx < 4; dx++) {
            for (let dy = 0; dy < 4; dy++) {
                await planTile(14, x * 4 + dx, y * 4 + dy, tiles);
            }
        }
        assert.deepEqual(asked, [`12/${x}/${y}`]);
    });
});

describe('the imagery of a country at sea', () => {
    const seas = async (at: [number, number, number]) =>
        (await planTile(...at, savedTiles().tiles)).seas.map(({ source }) => source.id).sort();

    it('is tried on the coast of the countries whose imagery goes out to sea', async () => {
        // Cape Town, Kinmen, the Shiretoko peninsula and Honolulu
        assert.deepEqual(await seas(tile(18.38, -33.915, 14)), ['ZA']);
        assert.deepEqual(await seas(tile(118.29, 24.43, 13)), ['TW']);
        assert.deepEqual(await seas(tile(145.19, 44.02, 14)), ['JP']);
        assert.deepEqual(await seas(tile(-157.87, 21.29, 13)), ['US-HI']);
    });

    it('is tried at sea next to the coast, within the border of the country at sea', async () => {
        // off the Grande Plage of Biarritz, on a tile without land
        assert.deepEqual(await seas(tile(-1.5675, 43.4905, 17)), ['FR']);
        // the bay of Txingudi, between Hendaye and Hondarribia
        assert.deepEqual(await seas(tile(-1.79, 43.375, 15)), ['ES', 'FR']);
    });

    it('is tried at sea without land in the tile of the countries, next to the coast', async () => {
        // off Cape Hangklip, next to the coast, and 9 km from it
        assert.deepEqual(await seas(tile(18.7976, -34.3525, 14)), ['ZA']);
        assert.deepEqual(await seas(tile(18.7097, -34.3525, 14)), []);
    });

    it('is tried at sea within its reach of the coast, across the tiles of the countries', async () => {
        // off Biarritz, with the coast only in the tile of the countries to the east, within 500 m
        const at = tile(-1.5848, 43.4748, 16);
        assert.deepEqual(await seas(at), ['FR']);
        // 1.5 km away
        assert.deepEqual(await seas(tile(-1.6013, 43.4748, 16)), []);
        const { tiles, asked } = savedTiles();
        const unreachable: CountryTiles = async (z, x, y) => {
            if (x === 2030) throw new Error('unreachable');
            return tiles(z, x, y);
        };
        // left out when that one cannot be fetched
        assert.deepEqual((await planTile(...at, unreachable)).seas, []);
        assert.ok(asked.includes('12/2029/1497'));
    });

    it('is not tried far from the coast', async () => {
        // 5 km off Biarritz, within the border of France at sea
        assert.deepEqual(await seas(tile(-1.625, 43.5, 16)), []);
    });

    it('is tried for every country, not inland nor outside its imagery', async () => {
        // New Plymouth
        assert.deepEqual(await seas(tile(174.07, -39.055, 15)), ['NZ']);
        // Basel
        assert.deepEqual(await seas([13, 4268, 2861]), []);
        // Matsu, without imagery
        assert.deepEqual(await seas(tile(119.93, 26.155, 14)), []);
    });

    it('is tried for a region at sea, up to the waters of its country', async () => {
        // off Genoa, in the waters of Liguria
        assert.deepEqual(await seas(tile(8.93, 44.398, 16)), ['IT-42']);
        // farther out, beyond the reach of the coast
        assert.deepEqual(await seas(tile(8.93, 44.37, 16)), []);
    });
});

describe('fallbackNeeded', () => {
    it('is not needed up to zoom 12, where the imagery of the whole world is', async () => {
        const { asked, tiles } = savedTiles();
        // a tile of 512 pixels at zoom 11 covers four tiles of the open imagery at zoom 12
        assert.equal(await fallbackNeeded(...tile(-0.12, 51.5, 11), tiles), false);
        assert.deepEqual(asked, []);
    });

    it('is needed on land far from every country', async () => {
        const { tiles } = savedTiles();
        assert.equal(await fallbackNeeded(...tile(-0.12, 51.5, 13), tiles), true);
    });

    it('is not needed far from land, without asking for countries', async () => {
        const { asked, tiles } = savedTiles();
        assert.equal(await fallbackNeeded(...tile(-30, 40, 12), tiles), false);
        assert.deepEqual(asked, []);
    });

    it('is not needed where the countries cover the land of its four tiles', async () => {
        const { tiles } = savedTiles();
        // Cape Town, and its coast
        assert.equal(await fallbackNeeded(...tile(18.38, -33.915, 13), tiles), false);
    });

    it('is not needed where the countries cover its four tiles', async () => {
        const { tiles } = savedTiles();
        // Paris, and Wattrelos between France and Belgium
        assert.equal(await fallbackNeeded(...tile(2.35, 48.85, 14), tiles), false);
        assert.equal(await fallbackNeeded(12, 2083, 1375, tiles), false);
    });

    it('is needed where one of its four tiles is outside the countries', async () => {
        const { tiles } = savedTiles();
        // Basel, with a tile entirely in Germany
        assert.equal(await fallbackNeeded(12, 2134, 1430, tiles), true);
    });
});

const FALLBACK =
    '© Stadia Maps © CNES, Distribution Airbus DS, © Airbus DS, © PlanetObserver (Contains Copernicus Data)';

describe('attributionsOf', () => {
    const credits = async (tilesInView: [number, number, number][]) => {
        const { open, fallback } = await attributionsOf(
            tilesInView.map(([z, x, y]) => ({ z, x, y })),
            savedTiles().tiles
        );
        return { open: open.replace(/<[^>]*>/g, ''), fallback: fallback.replace(/<[^>]*>/g, '') };
    };

    it('credits only the imagery of the whole world up to zoom 12', async () => {
        assert.deepEqual(await credits([tile(6.63, 46.52, 12)]), {
            open: 'IGN-F/Géoplateforme',
            fallback: '',
        });
    });

    it('credits the countries in view, each once', async () => {
        // Paris, twice, and Basel
        assert.deepEqual(
            await credits([tile(2.35, 48.85, 15), tile(2.35, 48.85, 14), [13, 4268, 2861]]),
            { open: 'swisstopo, IGN-F/Géoplateforme', fallback: FALLBACK }
        );
        assert.equal((await credits([tile(-94.6075, 39.11, 13)])).open, 'USDA');
    });

    it('credits only the fallback on land far from every country', async () => {
        assert.deepEqual(await credits([tile(-0.12, 51.5, 14)]), {
            open: '',
            fallback: FALLBACK,
        });
    });

    it('credits the imagery of the whole world at sea', async () => {
        assert.deepEqual(await credits([tile(-30, 40, 14)]), {
            open: 'IGN-F/Géoplateforme',
            fallback: FALLBACK,
        });
        // Cape Town, and its coast
        assert.deepEqual(await credits([tile(18.38, -33.915, 14)]), {
            open: 'IGN-F/Géoplateforme, State Copyright © Chief Directorate: National Geo-spatial Information',
            fallback: FALLBACK,
        });
    });

    it('credits the imagery of the whole world for the far tiles of a tilted map', async () => {
        assert.deepEqual(await credits([tile(-0.12, 51.5, 14), tile(-0.12, 51.5, 11)]), {
            open: 'IGN-F/Géoplateforme',
            fallback: FALLBACK,
        });
    });
});

describe('without the commercial fallback, as on embedded maps', () => {
    /** Runs the test without the fallback, then uses it again for the other tests. */
    const withoutFallback = (test: () => Promise<void>) => async () => {
        useCommercialFallback(false);
        try {
            await test();
        } finally {
            useCommercialFallback(true);
        }
    };

    it(
        'takes a tile of land far from every country from the imagery of the whole world',
        withoutFallback(async () => {
            const { tiles } = savedTiles();
            // London
            assert.deepEqual(await plan(tile(-0.12, 51.5, 14), tiles), {
                parts: [],
                fallback: true,
                world: 'all',
            });
        })
    );

    it(
        'takes a tile from the imagery of the whole world while the tileset cannot be reached',
        withoutFallback(async () => {
            const unreachable: CountryTiles = async () => {
                throw new Error('offline');
            };
            // Bern
            assert.deepEqual(await plan(tile(7.45, 46.95, 14), unreachable), {
                parts: [],
                fallback: true,
                world: 'all',
            });
        })
    );

    it(
        'credits the imagery of the whole world in its place',
        withoutFallback(async () => {
            const { open, fallback } = await attributionsOf(
                [tile(-0.12, 51.5, 14)].map(([z, x, y]) => ({ z, x, y })),
                savedTiles().tiles
            );
            assert.equal(open.replace(/<[^>]*>/g, ''), 'IGN-F/Géoplateforme');
            assert.equal(fallback, '');
        })
    );
});

describe('trackOpenSatelliteAttribution', () => {
    it('changes the credits of the sources with the view, and has the control read them', async () => {
        const map = new (class extends maplibregl.Evented {})() as unknown as maplibregl.Map;
        const fired: string[] = [];
        const sources: Record<string, { tiles: string[]; attribution?: string }> = {};
        const add = (id: string, protocol: string) => {
            const spec = { type: 'raster', tiles: [`${protocol}://{z}/{x}/{y}`] };
            const tell = () =>
                map.fire(
                    new maplibregl.MapSourceDataEvent('sourcedata', {
                        sourceDataType: 'metadata',
                        sourceId: id,
                        source: spec as maplibregl.RasterSourceSpecification,
                    })
                );
            sources[id] = Object.assign({}, spec, {
                fire: (event: maplibregl.MapSourceDataEvent) => {
                    assert.equal(event.sourceDataType, 'metadata');
                    fired.push(id);
                    tell();
                },
            });
            tell();
        };
        let view = tile(-0.12, 51.5, 10);
        Object.assign(map, {
            getSource: (id: string) => sources[id],
            coveringTiles: () => [{ canonical: { z: view[0], x: view[1], y: view[2] } }],
        });
        const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

        trackOpenSatelliteAttribution(map);
        add('satellite', 'opensat');
        add('fallback', 'opensat-fallback');
        await settled();
        assert.match(sources.satellite.attribution ?? '', /^<a [^>]*>IGN-F\/Géoplateforme<\/a>$/);
        assert.equal(sources.fallback.attribution, undefined);
        assert.deepEqual(fired, ['satellite']);

        // the Atlantic, far from land, which needs no tile of the countries
        view = tile(-30, 40, 14);
        map.fire('moveend');
        await settled();
        assert.match(sources.satellite.attribution ?? '', /IGN-F\/Géoplateforme/);
        assert.match(sources.fallback.attribution ?? '', /Stadia Maps/);

        // nothing to change
        fired.length = 0;
        map.fire('moveend');
        await settled();
        assert.deepEqual(fired, []);
    });
});
