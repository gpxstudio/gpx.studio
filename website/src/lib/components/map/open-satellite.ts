import * as maplibregl from 'maplibre-gl';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { inDesktopApp } from '$lib/engine/backend';

/**
 * A satellite basemap made of the open imagery of national mapping agencies, in two layers drawn
 * through custom protocols:
 * - above, the open imagery: each tile is taken from the agency whose country covers it, the
 *   tiles on a border are put together on a canvas clipped to the border of each country, the
 *   sea is taken from the agency whose waters it is in, up to `COAST_REACH` from its land, and
 *   from IGN's imagery of the whole world, scaled up from zoom 12, elsewhere, and the rest is
 *   transparent;
 * - below, the commercial fallback, whose tiles are only fetched where the open imagery leaves
 *   land to see.
 * In the desktop app and on embedded maps, there is no commercial fallback: IGN's imagery of the
 * whole world fills all that the countries leave, on land too.
 */

const OPEN_SATELLITE_PROTOCOL = 'opensat';

type TileUrl = (z: number, x: number, y: number) => string;

type ImagerySource = {
    /** ISO code of the country, or of its part, in the tileset of the countries */
    id: string;
    /** Its credit, shown while its imagery is in view. */
    attribution: string;
    url: TileUrl;
    /** Above it, the tile of this zoom level is scaled up. */
    maxzoom: number;
    /** Below it, the tiles of this zoom level are put together. */
    minzoom?: number;
    /**
     * Its server only answers pages on https: in the desktop app, whose page is on
     * `tauri://localhost`, its tiles are fetched by the app's process; elsewhere, such as in
     * development on http, the country is left to the fallback.
     */
    httpsOnly?: boolean;
    /** Its images are in PNG, with transparency, where part of them is missing. */
    holes?: boolean;
};

const xyz =
    (template: string): TileUrl =>
    (z, x, y) =>
        template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));

/** The bounds of the tile in Web Mercator: west, south, east and north. */
function tileBounds(z: number, x: number, y: number) {
    const half = 20037508.342789244;
    const size = (2 * half) / 2 ** z;
    return [x * size - half, half - (y + 1) * size, (x + 1) * size - half, half - y * size];
}

/**
 * For a WMS: the tile as an image of its bounds in Web Mercator. A WMS that draws nothing below
 * the scale of zoom `minzoom` is asked for a larger image there, at that scale.
 */
const wms =
    (base: string, minzoom = 0): TileUrl =>
    (z, x, y) => {
        const pixels = 256 * 2 ** Math.max(0, minzoom - z);
        return `${base}&SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:3857&WIDTH=${pixels}&HEIGHT=${pixels}&BBOX=${tileBounds(z, x, y).join(',')}`;
    };

const ignAttribution =
    '<a href="https://geoservices.ign.fr/" target="_blank">IGN-F/Géoplateforme</a>';

const ignOrthophotos = xyz(
    'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}'
);

/**
 * Up to zoom 12, IGN's orthophotos cover the whole world with a mosaic of satellite images: all
 * tiles come from it there, and the national sources and the commercial fallback only above.
 */
const world: ImagerySource = {
    id: 'world',
    attribution: ignAttribution,
    url: ignOrthophotos,
    maxzoom: 12,
};

/** For an image server of ArcGIS: the tile as an image of its bounds in Web Mercator. */
const arcgis =
    (base: string): TileUrl =>
    (z, x, y) =>
        `${base}/exportImage?f=image&format=jpgpng&bboxSR=3857&imageSR=3857&size=256,256&bbox=${tileBounds(z, x, y).join(',')}`;

const naip = arcgis(
    'https://apps.geo.fpac.usda.gov/geo-imagery/rest/services/naip/conus_naip/ImageServer'
);

/** The states whose imagery is that of the NAIP, from the USDA. */
// prettier-ignore
const naipStates = [
    'AL', 'AR', 'CA', 'CT', 'FL', 'GA', 'IA', 'ID', 'IL', 'IN', 'KS', 'KY',
    'LA', 'MA', 'ME', 'MI', 'MN', 'MO', 'MS', 'MT', 'NC', 'ND', 'NE', 'NH',
    'NJ', 'NM', 'NV', 'NY', 'OH', 'OK', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX',
    'UT', 'VT', 'WI', 'WV', 'WY',
];

/**
 * For the states missing from it, the NAIP from the Forest Service and GeoPlatform, which is
 * slower.
 */
const naipPlus = arcgis(
    'https://imagery.geoplatform.gov/iipp/rest/services/NAIP/NAIP_plus/ImageServer'
);
const naipPlusStates = ['AZ', 'CO', 'DE', 'HI', 'WA'];

/**
 * The regions of Italy, San Marino and the Vatican, by the year of their imagery from AGEA: each
 * is covered by a single one.
 */
// prettier-ignore
const ageaRegions = {
    // Liguria, Tuscany, Marche, Abruzzo, Puglia, Sicily and Sardinia
    2022: ['IT-42', 'IT-52', 'IT-57', 'IT-65', 'IT-75', 'IT-82', 'IT-88'],
    // Trentino-South Tyrol, Friuli-Venezia Giulia, Emilia-Romagna, Umbria, Lazio, Campania and
    // Basilicata
    2023: ['IT-32', 'IT-36', 'IT-45', 'IT-55', 'IT-62', 'IT-72', 'IT-77', 'SM', 'VA'],
    // Piedmont, Aosta Valley, Lombardy, Veneto, Molise and Calabria
    2024: ['IT-21', 'IT-23', 'IT-25', 'IT-34', 'IT-67', 'IT-78'],
};

const agea = Object.entries(ageaRegions).flatMap(([year, regions]): ImagerySource[] => {
    const url = xyz(
        `https://geoportale.agea.gov.it/image/rest/services/AgEA/Ortofoto_AgEA_${year}/ImageServer/tile/{z}/{y}/{x}`
    );
    return regions.map((id) => ({
        id,
        attribution:
            '© <a href="https://geoportale.agea.gov.it/legal-notes" target="_blank">AGEA CC BY 4.0</a>',
        url,
        // the images of Basilicata stop at zoom 16
        maxzoom: id === 'IT-77' ? 16 : 18,
    }));
});

const swissimage = xyz(
    'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg'
);

/** In order of priority, the first one covering a point is used. */
const sources: ImagerySource[] = [
    // Liechtenstein is in the imagery of Switzerland
    ...['CH', 'LI'].map((id) => ({
        id,
        attribution: '<a href="https://www.swisstopo.admin.ch/" target="_blank">swisstopo</a>',
        url: swissimage,
        maxzoom: 20,
    })),
    ...['FR', 'MC'].map((id) => ({
        id,
        attribution: ignAttribution,
        url: ignOrthophotos,
        maxzoom: 19,
    })),
    {
        id: 'ES',
        attribution: 'PNOA © <a href="https://www.ign.es/" target="_blank">IGN España</a>',
        url: xyz(
            'https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}'
        ),
        maxzoom: 19,
    },
    {
        id: 'AT',
        attribution: '<a href="https://basemap.at/" target="_blank">basemap.at</a>',
        url: xyz(
            'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'NL',
        attribution: '<a href="https://www.pdok.nl/" target="_blank">PDOK</a>',
        url: xyz(
            'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'LU',
        attribution: '<a href="https://geoportail.lu/" target="_blank">geoportail.lu</a>',
        url: xyz(
            'https://wmts1.geoportail.lu/opendata/wmts/ortho_latest/GLOBAL_WEBMERCATOR_4_V3/{z}/{x}/{y}.jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'CZ',
        attribution: '<a href="https://cuzk.gov.cz/" target="_blank">ČÚZK</a>',
        url: xyz(
            'https://ags.cuzk.gov.cz/arcgis1/rest/services/ORTOFOTO_WM/MapServer/tile/{z}/{y}/{x}'
        ),
        maxzoom: 19,
    },
    {
        id: 'BE',
        attribution: '<a href="https://www.ngi.be/" target="_blank">NGI/IGN</a>',
        url: xyz(
            'https://wmts.ngi.be/inspire/ortho/1.0.0/orthoimage_coverage/default/3857/latest/{z}/{y}/{x}.png'
        ),
        maxzoom: 19,
    },
    {
        id: 'PL',
        attribution: '<a href="https://www.geoportal.gov.pl/" target="_blank">GUGiK</a>',
        url: xyz(
            'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMTS/StandardResolution?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTOFOTOMAPA&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=EPSG:3857&TILEMATRIX=EPSG:3857:{z}&TILEROW={y}&TILECOL={x}'
        ),
        maxzoom: 19,
    },
    {
        // mainland Portugal only, without its islands
        id: 'PT',
        attribution: '<a href="https://www.dgterritorio.gov.pt/" target="_blank">DGT</a>',
        url: wms(
            'https://cartografia.dgterritorio.gov.pt/wms/ortos2025?LAYERS=Ortos2025-RGB&FORMAT=image/jpeg',
            // blank at zoom 13
            14
        ),
        maxzoom: 19,
    },
    {
        // Madeira
        id: 'PT-30',
        attribution:
            '<a href="https://irig.madeira.gov.pt/" target="_blank">DROTE, iRIG-Madeira</a>',
        url: wms(
            'https://irig-sig.madeira.gov.pt/ows/pg/qwc_config/DIR_orto_mosaico?LAYERS=Ortos&FORMAT=image/jpeg'
        ),
        maxzoom: 20,
    },
    ...agea,
    {
        id: 'DK',
        attribution:
            'GeoDanmark © <a href="https://klimadatastyrelsen.dk/" target="_blank">Klimadatastyrelsen</a>',
        url: xyz(
            'https://wmts.datafordeler.dk/GeoDanmarkOrto/orto_foraar_webm/1.0.0/WMTS/orto_foraar_webm/default/DFD_GoogleMapsCompatible/{z}/{y}/{x}.jpg?apikey=pDSRuC5YLFT3jHf4XbaWDGSa9Td4TfYiGiB7YfhCKikJhZE6xibJAlaNp1KpDAzHdDss9DSKdq3nNoT2UFU3cmecaLrcRNTOc'
        ),
        maxzoom: 20,
    },
    {
        id: 'SI',
        attribution:
            '<a href="https://www.e-prostor.gov.si/" target="_blank">Geodetska uprava Republike Slovenije</a>',
        url: wms(
            'https://ipi.eprostor.gov.si/wms-si-gurs-dts/ows?LAYERS=SI.GURS.ZPDZ:DOF025_3857&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'SK',
        attribution: '© <a href="https://www.geoportal.sk/" target="_blank">GKÚ, NLC</a>',
        url: wms(
            'https://zbgisws.skgeodesy.sk/zbgis_ortofoto_wms/service.svc/get?LAYERS=1&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
        httpsOnly: true,
    },
    {
        id: 'EE',
        attribution:
            '<a href="https://geoportaal.maaamet.ee/" target="_blank">Republic of Estonia Land and Spatial Development Board</a>',
        // its rows are counted from the south
        url: (z, x, y) =>
            `https://tiles.maaamet.ee/tm/tms/1.0.0/foto@GMC/${z}/${x}/${2 ** z - 1 - y}.png`,
        maxzoom: 18,
    },
    {
        id: 'NZ',
        attribution:
            '© <a href="https://www.linz.govt.nz/linz-copyright" target="_blank">LINZ CC BY 4.0</a> © <a href="https://www.linz.govt.nz/data/linz-data/linz-basemaps/data-attribution" target="_blank">Imagery Basemap contributors</a>',
        url: xyz(
            'https://basemaps.linz.govt.nz/v1/tiles/aerial/WebMercatorQuad/{z}/{x}/{y}.webp?api=d01fbtg0ar23gctac5m0jgyy2ds'
        ),
        maxzoom: 20,
    },
    {
        id: 'JP',
        attribution:
            '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank">国土地理院</a>',
        url: xyz('https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'),
        // satellite images below
        minzoom: 14,
        maxzoom: 18,
    },
    {
        id: 'TW',
        attribution:
            '© <a href="https://maps.nlsc.gov.tw/" target="_blank">內政部國土測繪中心 (NLSC)</a>',
        url: xyz('https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{z}/{y}/{x}'),
        // satellite images with clouds below
        minzoom: 14,
        maxzoom: 19,
    },
    {
        id: 'ZA',
        attribution:
            'State Copyright © <a href="https://ngi.dlrrd.gov.za/" target="_blank">Chief Directorate: National Geo-spatial Information</a>',
        // from the server of OpenStreetMap in South Africa
        url: xyz('https://aerial.openstreetmap.org.za/ngi-aerial/{z}/{x}/{y}.jpg'),
        maxzoom: 19,
    },
    // Germany, by state: Baden-Württemberg is left to the fallback, its services often give blank
    // tiles
    {
        id: 'DE-BY',
        attribution:
            '© <a href="https://geodaten.bayern.de/" target="_blank">Bayerische Vermessungsverwaltung</a>',
        url: xyz('https://wmtsod1.bayernwolke.de/wmts/by_dop/smerc/{z}/{x}/{y}'),
        maxzoom: 19,
    },
    {
        id: 'DE-MV',
        attribution: '© <a href="https://www.laiv-mv.de/" target="_blank">GeoBasis-DE/M-V</a>',
        // its tile matrices are numbered from zoom 5
        url: (z, x, y) =>
            `https://www.geodaten-mv.de/dienste/dop_wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=mv_dop&STYLE=default&FORMAT=image/png&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX=${String(z - 5).padStart(2, '0')}&TILEROW=${y}&TILECOL=${x}`,
        maxzoom: 19,
    },
    {
        id: 'DE-BB',
        attribution: '© <a href="https://geobasis-bb.de/" target="_blank">GeoBasis-DE/LGB</a>',
        url: wms(
            'https://isk.geobasis-bb.de/mapproxy/dop20c/service/wms?LAYERS=bebb_dop20c&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        // the service of Brandenburg, which has Berlin too
        id: 'DE-BE',
        attribution:
            '© <a href="https://www.berlin.de/sen/sbw/stadtdaten/geoportal/" target="_blank">Geoportal Berlin</a>',
        url: wms(
            'https://isk.geobasis-bb.de/mapproxy/dop20c/service/wms?LAYERS=bebb_dop20c&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        // Bremen and Bremerhaven
        id: 'DE-HB',
        attribution:
            '© <a href="https://www.geo.bremen.de/" target="_blank">Landesamt GeoInformation Bremen</a>',
        url: wms(
            'https://geodienste.bremen.de/wms_dop_lb?LAYERS=dop10_2025_HB,dop10_2025_BHV&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        // without its islands in the North Sea, as in the tileset of the countries
        id: 'DE-HH',
        attribution: '© <a href="https://www.hamburg.de/" target="_blank">LGV Hamburg</a>',
        url: wms(
            'https://geodienste.hamburg.de/wms_dop_zeitreihe_unbelaubt?LAYERS=dop_zeitreihe_unbelaubt&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'DE-HE',
        attribution: '© <a href="https://hvbg.hessen.de/" target="_blank">HVBG</a>',
        url: wms(
            'https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows?LAYERS=he_dop_rgb&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'DE-NI',
        attribution: '© <a href="https://www.lgln.niedersachsen.de/" target="_blank">LGLN</a>',
        url: wms(
            'https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms?LAYERS=ni_dop20&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'DE-NW',
        attribution:
            '© <a href="https://www.bezreg-koeln.nrw.de/" target="_blank">Geobasis NRW</a>',
        url: wms('https://www.wms.nrw.de/geobasis/wms_nw_dop?LAYERS=nw_dop_rgb&FORMAT=image/jpeg'),
        maxzoom: 19,
    },
    {
        id: 'DE-RP',
        attribution:
            '© <a href="https://lvermgeo.rlp.de/" target="_blank">GeoBasis-DE/LVermGeoRP</a>',
        url: wms(
            'https://geo4.service24.rlp.de/wms/rp_dop20.fcgi?LAYERS=rp_dop20&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'DE-SL',
        attribution: '© <a href="https://geoportal.saarland.de/" target="_blank">LVGL Saarland</a>',
        url: wms(
            'https://geoportal.saarland.de/freewms/truedop?LAYERS=sl_dop20_rgb&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'DE-SN',
        attribution: '© <a href="https://www.geosn.sachsen.de/" target="_blank">GeoSN</a>',
        url: wms(
            'https://geodienste.sachsen.de/wms_geosn_dop-rgb/guest?LAYERS=sn_dop_020&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'DE-ST',
        attribution:
            '© <a href="https://www.lvermgeo.sachsen-anhalt.de/" target="_blank">GeoBasis-DE/LVermGeo LSA</a>',
        url: wms(
            'https://www.geodatenportal.sachsen-anhalt.de/wss/service/ST_LVermGeo_DOP_WMS_OpenData/guest?LAYERS=lsa_lvermgeo_dop20_2&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    {
        id: 'DE-SH',
        attribution:
            '© <a href="https://www.schleswig-holstein.de/" target="_blank">GeoBasis-DE/LVermGeo SH</a>',
        url: wms(
            'https://dienste.gdi-sh.de/WMS_SH_DOP20col_OpenGBD?LAYERS=sh_dop20_rgb&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
        httpsOnly: true,
    },
    {
        id: 'DE-TH',
        attribution: '© <a href="https://geoportal.thueringen.de/" target="_blank">GDI-Th</a>',
        url: wms(
            'https://www.geoproxy.geoportal-th.de/geoproxy/services/DOP?LAYERS=th_dop&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
    // The United States, by state: Alaska is left to the fallback. The USDA's server has none of
    // Maryland and the District of Columbia, and blurred images of Oregon and Virginia.
    ...[...naipStates, ...naipPlusStates].map((state) => ({
        id: `US-${state}`,
        attribution: '<a href="https://naip-usdaonline.hub.arcgis.com/" target="_blank">USDA</a>',
        url: naipPlusStates.includes(state) ? naipPlus : naip,
        maxzoom: 18,
        holes: true,
    })),
    {
        id: 'US-OR',
        attribution:
            '<a href="https://www.oregon.gov/eis/geo/" target="_blank">State of Oregon</a>',
        url: arcgis(
            'https://imagery.oregonexplorer.info/arcgis/rest/services/OSIP_2024/OSIP_2024_WM/ImageServer'
        ),
        maxzoom: 19,
        holes: true,
    },
    {
        id: 'US-VA',
        attribution: '<a href="https://vgin.vdem.virginia.gov/" target="_blank">VGIN</a>',
        url: xyz(
            'https://vginmaps.vdem.virginia.gov/arcgis/rest/services/VBMP_Imagery/MostRecentImagery_WGS/MapServer/tile/{z}/{y}/{x}'
        ),
        maxzoom: 19,
        holes: true,
    },
    {
        id: 'US-MD',
        attribution: '<a href="https://imap.maryland.gov/" target="_blank">MD iMAP</a>',
        url: arcgis(
            'https://mdgeodata.md.gov/imagery/rest/services/SixInch/SixInchImagery/ImageServer'
        ),
        maxzoom: 19,
        holes: true,
    },
    {
        id: 'US-DC',
        attribution: '© <a href="https://opendata.dc.gov/" target="_blank">DC GIS CC BY 4.0</a>',
        url: wms(
            'https://imagery.dcgis.dc.gov/dcgis/services/Ortho/Ortho_2025/ImageServer/WMSServer?LAYERS=Ortho_2025&FORMAT=image/jpeg'
        ),
        maxzoom: 19,
    },
];

/** The credits of the sources, each once, in the order of the list. */
function creditsOf(used: Iterable<ImagerySource>) {
    const credits = new Set(Array.from(used, (source) => source.attribution));
    return [...new Set(sources.map((source) => source.attribution))]
        .filter((credit) => credits.has(credit))
        .join(', ');
}

// Countries, from the tileset of their polygons, built from the borders of OpenStreetMap

const COUNTRIES_URL = xyz('https://tiles.gpx.studio/satellite-countries/{z}/{x}/{y}.mvt');
/** The only zoom level of the tileset. */
const COUNTRIES_ZOOM = 12;

const onHttps = typeof location === 'undefined' || location.protocol === 'https:';
/** In the desktop app, the tiles of the sources that are `httpsOnly` are fetched by its process. */
const desktop = inDesktopApp();
/**
 * Whether the commercial fallback fills what the countries leave on land: not in the desktop app,
 * nor on embedded maps, where the imagery of the whole world does.
 */
let commercialFallback = !desktop;

/** Leaves out the commercial fallback, or uses it again where it can be (not in the desktop app). */
export function useCommercialFallback(use: boolean) {
    commercialFallback = use && !desktop;
}
const sourceByCountry = new Map(
    sources
        .filter((source) => onHttps || desktop || !source.httpsOnly)
        .map((source) => [source.id, source])
);

/**
 * The tiles of the countries and of the land, from their tileset: null where there is none, at
 * sea. They are rejected when the tileset cannot be reached.
 */
export type CountryTiles = (z: number, x: number, y: number) => Promise<ArrayBuffer | null>;

async function fetchCountryTile(z: number, x: number, y: number): Promise<ArrayBuffer | null> {
    const response = await fetch(COUNTRIES_URL(z, x, y));
    // none, as an empty answer (204) or not found
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`No tile of the countries at ${z}/${x}/${y}`);
    const bytes = await response.arrayBuffer();
    return bytes.byteLength > 0 ? bytes : null;
}

/**
 * A tile of the countries is shared by the 4^(z - 12) tiles of imagery inside it: the last ones,
 * for each way of getting them.
 */
const countryTiles = new WeakMap<CountryTiles, Map<string, Promise<ArrayBuffer | null>>>();

function getCountryTile(x: number, y: number, tiles: CountryTiles) {
    let cache = countryTiles.get(tiles);
    if (!cache) countryTiles.set(tiles, (cache = new Map()));
    const key = `${x}/${y}`;
    let tile = cache.get(key);
    if (tile) {
        // the last used, at the end of the map
        cache.delete(key);
    } else {
        tile = tiles(COUNTRIES_ZOOM, x, y);
        // to be asked for again, once the tileset can be reached
        tile.catch(() => cache.get(key) === tile && cache.delete(key));
        if (cache.size >= 256) cache.delete(cache.keys().next().value!);
    }
    cache.set(key, tile);
    return tile;
}

/**
 * The tiles of zoom `zoom` where there is land or a country, numbered y * 2^zoom + x, as runs of
 * consecutive tiles, from `starts[i]` to before `ends[i]`.
 */
type Areas = { zoom: number; starts: number[]; ends: number[] };
let areas: Promise<Areas> | null = null;

function getAreas() {
    areas ??= import('$lib/data/satellite-countries.json').then(({ default: { zoom, runs } }) => {
        // each run is given as the number of tiles since the end of the last one, then its length
        const starts: number[] = [];
        const ends: number[] = [];
        let end = 0;
        for (let i = 0; i < runs.length; i += 2) {
            starts.push(end + runs[i]);
            end += runs[i] + runs[i + 1];
            ends.push(end);
        }
        return { zoom, starts, ends };
    });
    return areas;
}

/** Whether there is land or a country in the tile, at or above zoom `areas.zoom`. */
function hasLand({ zoom, starts, ends }: Areas, z: number, x: number, y: number) {
    const d = z - zoom;
    const tile = (y >> d) * 2 ** zoom + (x >> d);
    // the last run that starts at or before the tile
    let low = 0;
    let high = starts.length;
    while (low < high) {
        const middle = (low + high) >> 1;
        if (starts[middle] <= tile) low = middle + 1;
        else high = middle;
    }
    return low > 0 && tile < ends[low - 1];
}

// Geometry, in pixels of the tile of imagery

const TILE_SIZE = 256;
const TILE_AREA = TILE_SIZE * TILE_SIZE;

type Ring = [number, number][];

/** The ring cut to the tile (Sutherland–Hodgman), which keeps its orientation. */
function clipRing(ring: Ring): Ring {
    let points = ring;
    const edges: [(p: [number, number]) => number, number][] = [
        [(p) => p[0], 0],
        [(p) => -p[0], -TILE_SIZE],
        [(p) => p[1], 0],
        [(p) => -p[1], -TILE_SIZE],
    ];
    for (const [value, min] of edges) {
        if (points.length === 0) break;
        const clipped: Ring = [];
        for (let i = 0; i < points.length; i++) {
            const current = points[i];
            const previous = points[(i + points.length - 1) % points.length];
            const inCurrent = value(current) >= min;
            const inPrevious = value(previous) >= min;
            if (inCurrent !== inPrevious) {
                const t = (min - value(previous)) / (value(current) - value(previous));
                clipped.push([
                    previous[0] + t * (current[0] - previous[0]),
                    previous[1] + t * (current[1] - previous[1]),
                ]);
            }
            if (inCurrent) clipped.push(current);
        }
        points = clipped;
    }
    return points;
}

/** Positive for an outer ring of a vector tile, negative for a hole. */
function signedArea(ring: Ring) {
    let area = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    }
    return area / 2;
}

type Layer = VectorTile['layers'][string];

/** The polygon of the feature, in pixels of the tile of imagery, cut to it, with its area. */
function polygonInTile(layer: Layer, i: number, z: number, x: number, y: number) {
    const d = z - COUNTRIES_ZOOM;
    const scale = (TILE_SIZE * 2 ** d) / layer.extent;
    const offsetX = (x - ((x >> d) << d)) * TILE_SIZE;
    const offsetY = (y - ((y >> d) << d)) * TILE_SIZE;
    const rings = layer
        .feature(i)
        .loadGeometry()
        .map((ring) => clipRing(ring.map((p) => [p.x * scale - offsetX, p.y * scale - offsetY])))
        .filter((ring) => ring.length >= 3);
    return { rings, area: rings.reduce((sum, ring) => sum + signedArea(ring), 0) };
}

/** The land in the tile, cut to it, with its area: none in a tile of the countries all at sea. */
function landInTile(layers: VectorTile['layers'], z: number, x: number, y: number) {
    const layer = layers.land;
    const land = { rings: [] as Ring[], area: 0 };
    for (let i = 0; i < (layer?.length ?? 0); i++) {
        const { rings, area } = polygonInTile(layer, i, z, x, y);
        land.rings.push(...rings);
        land.area += area;
    }
    return land;
}

/**
 * The polygons of the countries with imagery in the tile, cut to it, with their area: on land, or
 * out to their border at sea with `waters`. Neighbours with the same imagery, such as most of the
 * United States, are taken as one.
 */
function countriesInTile(
    layers: VectorTile['layers'],
    z: number,
    x: number,
    y: number,
    name: 'countries' | 'waters' = 'countries'
): { source: ImagerySource; rings: Ring[]; area: number }[] {
    const layer = layers[name];
    if (!layer) return [];
    const countries: { source: ImagerySource; rings: Ring[]; area: number }[] = [];
    for (let i = 0; i < layer.length; i++) {
        const source = sourceByCountry.get(String(layer.feature(i).properties.country));
        if (!source) continue;
        const { rings, area } = polygonInTile(layer, i, z, x, y);
        // less than a pixel: a polygon of the tile of the countries outside this one
        if (area < 1) continue;
        const same = countries.find(
            (country) =>
                country.source.url === source.url &&
                // Basilicata has the imagery of its neighbours, but not as close
                Math.min(country.source.maxzoom, z) === Math.min(source.maxzoom, z)
        );
        if (same) {
            same.rings.push(...rings);
            same.area += area;
        } else {
            countries.push({ source, rings, area });
        }
    }
    return countries;
}

// Imagery

/** The image, as the process of the desktop app fetches it: empty when it is not an image. */
async function fetchInDesktopApp(url: string, signal: AbortSignal): Promise<ArrayBuffer | null> {
    const { invoke } = await import('@tauri-apps/api/core');
    const bytes = await invoke<ArrayBuffer>('fetch_image', { url });
    signal.throwIfAborted();
    return bytes.byteLength > 0 ? bytes : null;
}

async function fetchBytes(
    url: string,
    signal: AbortSignal,
    httpsOnly = false
): Promise<ArrayBuffer | null> {
    try {
        let bytes: ArrayBuffer | null;
        if (httpsOnly && desktop) {
            bytes = await fetchInDesktopApp(url, signal);
        } else {
            const response = await fetch(url, { signal });
            if (!response.ok) return null;
            const contentType = response.headers.get('content-type') ?? '';
            if (!contentType.startsWith('image/')) return null;
            bytes = await response.arrayBuffer();
        }
        if (!bytes) return null;
        return (await isBlank(bytes)) ? null : bytes;
    } catch (e) {
        if (signal.aborted) throw e;
        return null;
    }
}

/**
 * Whether the image is all white or transparent: what some agencies give where they have no
 * imagery, such as IGN on the French part of Lake Geneva. Such an image is small, the others
 * are not even decoded.
 */
async function isBlank(bytes: ArrayBuffer) {
    if (bytes.byteLength > 4096) return false;
    try {
        const image = await createImageBitmap(new Blob([bytes]));
        const canvas = new OffscreenCanvas(16, 16);
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0, 16, 16);
        image.close();
        const pixels = context.getImageData(0, 0, 16, 16).data;
        for (let i = 0; i < pixels.length; i += 4) {
            const transparent = pixels[i + 3] < 8;
            const white = pixels[i] >= 250 && pixels[i + 1] >= 250 && pixels[i + 2] >= 250;
            if (!transparent && !white) return false;
        }
        return true;
    } catch {
        return false;
    }
}

type TileImage = { image: ImageBitmap; sx: number; sy: number; size: number; holes: boolean };

function isPng(bytes: ArrayBuffer) {
    return new Uint8Array(bytes, 0, 1)[0] === 0x89;
}

/**
 * The image of the tile, or of the part of its ancestor at the max zoom of the source, or of its
 * descendants at the min zoom.
 */
async function fetchImage(
    source: Omit<ImagerySource, 'id' | 'attribution'>,
    z: number,
    x: number,
    y: number,
    signal: AbortSignal
): Promise<TileImage | null> {
    const { url, maxzoom, minzoom = 0, holes, httpsOnly } = source;
    if (z < minzoom) return fetchDescendants(source, minzoom - z, z, x, y, signal);
    const d = Math.max(0, z - maxzoom);
    const bytes = await fetchBytes(url(z - d, x >> d, y >> d), signal, httpsOnly);
    return bytes && decodeImage(bytes, d, x, y, !!holes && isPng(bytes));
}

/** The tiles `d` zoom levels above that cover the tile, put together, with holes for those missing. */
async function fetchDescendants(
    source: Omit<ImagerySource, 'id' | 'attribution'>,
    d: number,
    z: number,
    x: number,
    y: number,
    signal: AbortSignal
): Promise<TileImage | null> {
    const n = 2 ** d;
    const tiles = await Promise.all(
        Array.from({ length: n * n }, (_, i) =>
            fetchImage(source, z + d, x * n + (i % n), y * n + Math.floor(i / n), signal)
        )
    );
    if (tiles.every((tile) => !tile)) return null;
    const canvas = new OffscreenCanvas(TILE_SIZE * n, TILE_SIZE * n);
    const context = canvas.getContext('2d')!;
    tiles.forEach((tile, i) => {
        if (!tile) return;
        context.save();
        context.translate((i % n) * TILE_SIZE, Math.floor(i / n) * TILE_SIZE);
        drawImage(context, tile);
        context.restore();
        tile.image.close();
    });
    return {
        image: canvas.transferToImageBitmap(),
        sx: 0,
        sy: 0,
        size: canvas.width,
        holes: tiles.some((tile) => !tile || tile.holes),
    };
}

async function decodeImage(
    bytes: ArrayBuffer,
    d: number,
    x: number,
    y: number,
    holes: boolean
): Promise<TileImage | null> {
    try {
        const image = await createImageBitmap(new Blob([bytes]));
        const size = image.width / 2 ** d;
        return {
            image,
            sx: (x - ((x >> d) << d)) * size,
            sy: (y - ((y >> d) << d)) * size,
            size,
            holes,
        };
    } catch {
        return null;
    }
}

/** Clips to the polygon of the rings, or to what is outside it. */
function clipTo(context: OffscreenCanvasRenderingContext2D, rings: Ring[], outside = false) {
    context.beginPath();
    if (outside) context.rect(0, 0, TILE_SIZE, TILE_SIZE);
    for (const ring of rings) {
        ring.forEach(([px, py], i) => (i === 0 ? context.moveTo(px, py) : context.lineTo(px, py)));
        context.closePath();
    }
    context.clip('evenodd');
}

type TilePart = { source: ImagerySource; relation: 'full' | 'partial'; rings: Ring[] };

/**
 * Where IGN's imagery of the whole world is drawn in the tile, below the countries: nowhere, at
 * sea, outside the land, or everywhere.
 */
type WorldFill = 'none' | 'sea' | 'all';

export type TilePlan = {
    /** The sources, in drawing order: the one covering the whole tile, or those covering part of it. */
    parts: TilePart[];
    /** Whether the commercial fallback is needed below them, for land that they do not cover. */
    fallback: boolean;
    world: WorldFill;
    /** The land in the tile, outside which the sea is. */
    land: Ring[];
    /** The sea of the countries whose imagery is tried there, near their coast. */
    seas: TileSea[];
};

/**
 * The sea of a country in a tile: within its border at sea, `rings`, and `reach` pixels from its
 * land, `coast`, which is not cut to the tile.
 */
export type TileSea = { source: ImagerySource; rings: Ring[]; coast: Ring[]; reach: number };

/**
 * The land that the countries can leave uncovered without the fallback being needed: 1% of the
 * tile, for the coast, which is not drawn quite the same in the borders and in the land. The
 * imagery of the whole world is there instead.
 */
const UNCOVERED_LAND = TILE_AREA / 100;

/** How far from its land the imagery of a country is tried at sea, in metres. */
const COAST_REACH = 500;

/** `COAST_REACH` in pixels of the tile, at its latitude. */
function reachInPixels(z: number, y: number) {
    const n = 2 ** z;
    const latitude = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
    const metresPerPixel = (40075016.686 * Math.cos(latitude)) / (TILE_SIZE * n);
    return COAST_REACH / metresPerPixel;
}

/**
 * The land of the countries among those wanted that is within `reach` pixels of the tile, in its
 * pixels, not cut to it: from the tile of the countries that it is in, `layers`, and from those
 * around it that the reach goes into, which are fetched, and left out when they cannot be.
 */
async function coastsNear(
    z: number,
    x: number,
    y: number,
    layers: VectorTile['layers'],
    tiles: CountryTiles,
    wanted: Set<TileUrl>,
    reach: number
) {
    const areas = await getAreas();
    const d = z - COUNTRIES_ZOOM;
    const n = 2 ** COUNTRIES_ZOOM;
    // the tile with its reach around it
    const [min, max] = [-reach, TILE_SIZE + reach];
    const coasts = new Map<TileUrl, Ring[]>();
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const cx = (x >> d) + dx;
            const cy = (y >> d) + dy;
            if (cy < 0 || cy >= n) continue;
            // where the tile of the countries is, in pixels of the tile
            const left = ((cx << d) - x) * TILE_SIZE;
            const top = ((cy << d) - y) * TILE_SIZE;
            const size = TILE_SIZE << d;
            if (left > max || left + size < min || top > max || top + size < min) continue;
            let around = layers;
            if (dx !== 0 || dy !== 0) {
                // across the antimeridian
                const wx = (cx + n) % n;
                if (!hasLand(areas, COUNTRIES_ZOOM, wx, cy)) continue;
                const bytes = await getCountryTile(wx, cy, tiles).catch(() => null);
                if (!bytes) continue;
                around = new VectorTile(new PbfReader(bytes)).layers;
            }
            const layer = around.countries;
            if (!layer) continue;
            const scale = size / layer.extent;
            for (let i = 0; i < layer.length; i++) {
                const source = sourceByCountry.get(String(layer.feature(i).properties.country));
                if (!source || !wanted.has(source.url)) continue;
                for (const points of layer.feature(i).loadGeometry()) {
                    const ring: Ring = points.map((p) => [left + p.x * scale, top + p.y * scale]);
                    // with a side within the reach of the tile
                    const near = ring.some((a, k) => {
                        const b = ring[(k + 1) % ring.length];
                        return (
                            Math.max(a[0], b[0]) >= min &&
                            Math.min(a[0], b[0]) <= max &&
                            Math.max(a[1], b[1]) >= min &&
                            Math.min(a[1], b[1]) <= max
                        );
                    });
                    if (!near) continue;
                    if (!coasts.has(source.url)) coasts.set(source.url, []);
                    coasts.get(source.url)!.push(ring);
                }
            }
        }
    }
    return coasts;
}

/** How the tile is made, above zoom 12. */
export async function planTile(
    z: number,
    x: number,
    y: number,
    tiles: CountryTiles = fetchCountryTile
): Promise<TilePlan> {
    const sea: TilePlan = { parts: [], fallback: false, world: 'all', land: [], seas: [] };
    // up to zoom 12, the imagery of the whole world is everywhere
    if (z <= world.maxzoom) return sea;
    if (!hasLand(await getAreas(), z, x, y)) return sea;

    let bytes: ArrayBuffer | null;
    try {
        bytes = await getCountryTile(x >> (z - COUNTRIES_ZOOM), y >> (z - COUNTRIES_ZOOM), tiles);
    } catch {
        // without the tileset, all from the fallback
        return {
            parts: [],
            fallback: true,
            world: commercialFallback ? 'none' : 'all',
            land: [],
            seas: [],
        };
    }
    if (!bytes) return sea;
    const layers = new VectorTile(new PbfReader(bytes)).layers;
    const countries = countriesInTile(layers, z, x, y);
    // a pixel of margin, for the rounding of the coordinates of the tiles
    const whole = countries.find((country) => country.area >= TILE_AREA - TILE_SIZE);
    if (whole) {
        const parts: TilePart[] = [{ source: whole.source, relation: 'full', rings: [] }];
        return { parts, fallback: false, world: 'none', land: [], seas: [] };
    }
    const covered = countries.reduce((sum, country) => sum + country.area, 0);
    const land = landInTile(layers, z, x, y);
    const fallback = land.area - covered > UNCOVERED_LAND;
    let fill: WorldFill = 'none';
    if (covered < TILE_AREA - TILE_SIZE) {
        // without the commercial fallback, or where the countries cover the land, also on the land left
        if (!commercialFallback || !fallback) fill = 'all';
        else if (land.area < TILE_AREA - TILE_SIZE) fill = 'sea';
    }
    let seas: TilePlan['seas'] = [];
    if (land.area < TILE_AREA - TILE_SIZE) {
        const waters = countriesInTile(layers, z, x, y, 'waters');
        if (waters.length > 0) {
            const wanted = new Set(waters.map(({ source }) => source.url));
            const reach = reachInPixels(z, y);
            const coasts = await coastsNear(z, x, y, layers, tiles, wanted, reach);
            seas = waters
                .filter(({ source }) => coasts.has(source.url))
                .map(({ source, rings }) => ({
                    source,
                    rings,
                    coast: coasts.get(source.url)!,
                    reach,
                }));
        }
    }
    return {
        parts: countries.map(({ source, rings }) => ({ source, relation: 'partial', rings })),
        fallback,
        world: fill,
        land: fill === 'sea' || seas.length > 0 ? land.rings : [],
        seas,
    };
}

function transparentTile() {
    const canvas = new OffscreenCanvas(1, 1);
    // without a context, the canvas cannot give its image
    canvas.getContext('2d');
    return canvas.transferToImageBitmap();
}

/**
 * The image of the tile to draw on the sea within the waters of a country, up to `COAST_REACH`
 * from its land.
 */
function seaImage(tile: TileImage, { coast, reach }: TileSea) {
    const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE);
    const context = canvas.getContext('2d')!;
    // the land of the country and around it
    context.beginPath();
    for (const ring of coast) {
        ring.forEach(([px, py], i) => (i === 0 ? context.moveTo(px, py) : context.lineTo(px, py)));
        context.closePath();
    }
    context.lineWidth = 2 * reach;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.fill('evenodd');
    context.stroke();
    context.globalCompositeOperation = 'source-in';
    drawImage(context, tile);
    return canvas;
}

function drawImage(context: OffscreenCanvasRenderingContext2D, tile: TileImage) {
    const { image, sx, sy, size } = tile;
    context.drawImage(image, sx, sy, size, size, 0, 0, TILE_SIZE, TILE_SIZE);
}

/**
 * The tile of the layer of the open imagery: up to zoom 12, the imagery of the whole world, and
 * above, the imagery of each country clipped to its border, over that of the whole world at sea,
 * transparent elsewhere. What the source of a country does not give is taken from the commercial
 * fallback, whose layer below has nothing there. Without it, both are taken from the imagery of
 * the whole world instead.
 */
export async function loadTile(
    z: number,
    x: number,
    y: number,
    signal: AbortSignal
): Promise<ArrayBuffer | ImageBitmap> {
    if (z <= world.maxzoom) {
        return (await fetchBytes(world.url(z, x, y), signal)) ?? transparentTile();
    }
    const { parts, world: fill, land, seas } = await planTile(z, x, y);
    if (parts.length === 0 && fill === 'none') return transparentTile();

    let images: (TileImage | null)[];
    // the tile of a single country covering it, at a zoom level of its own (none at sea)
    const source = parts.length === 1 && parts[0].relation === 'full' ? parts[0].source : null;
    if (source && z >= (source.minzoom ?? 0) && z <= source.maxzoom) {
        const bytes = await fetchBytes(source.url(z, x, y), signal, source.httpsOnly);
        const holes = !!bytes && !!source.holes && isPng(bytes);
        // a single tile as it is, without drawing it again
        if (bytes && !holes) return bytes;
        images = [bytes && (await decodeImage(bytes, 0, x, y, holes))];
    } else {
        images = await Promise.all(parts.map((p) => fetchImage(p.source, z, x, y, signal)));
    }

    const missing = images.some((image) => !image || image.holes);
    const worldImage =
        fill !== 'none' || (!commercialFallback && missing)
            ? await fetchImage(world, z, x, y, signal)
            : null;
    // what the sources do not give: a quarter of the tile of 512 pixels of the commercial fallback
    // at the zoom level below, or without it, the imagery of the whole world
    const fallback = !commercialFallback
        ? worldImage
        : missing
          ? await fetchImage({ url: fallbackUrl, maxzoom: z - 1 }, z, x, y, signal)
          : null;
    // the imagery of the countries at sea, near their coast
    const atSea = await Promise.all(
        seas.map(async (sea) => {
            const i = parts.findIndex((p) => p.source.url === sea.source.url);
            const image = i >= 0 ? images[i] : await fetchImage(sea.source, z, x, y, signal);
            const canvas = image && seaImage(image, sea);
            if (i < 0) image?.image.close();
            return canvas && { canvas, waters: sea.rings };
        })
    );
    const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE);
    const context = canvas.getContext('2d')!;
    if (worldImage && fill !== 'none') {
        context.save();
        if (fill === 'sea') clipTo(context, land, true);
        drawImage(context, worldImage);
        context.restore();
    }
    parts.forEach((p, i) => {
        const image = images[i];
        context.save();
        if (p.relation === 'partial') clipTo(context, p.rings);
        if (fallback && (!image || image.holes)) drawImage(context, fallback);
        if (image) drawImage(context, image);
        context.restore();
        image?.image.close();
    });
    for (const sea of atSea) {
        if (!sea) continue;
        // within the border at sea of the country, outside the land
        context.save();
        clipTo(context, sea.waters);
        clipTo(context, land, true);
        context.drawImage(sea.canvas, 0, 0);
        context.restore();
    }
    worldImage?.image.close();
    if (fallback !== worldImage) fallback?.image.close();
    return canvas.transferToImageBitmap();
}

// The commercial fallback, in its own layer below, with its tiles of 512 pixels as they are (none
// in the desktop app and on embedded maps)

const OPEN_SATELLITE_FALLBACK_PROTOCOL = 'opensat-fallback';

const fallbackAttribution =
    '<a href="https://stadiamaps.com/attribution/" target="_blank">© Stadia Maps</a> © CNES, Distribution Airbus DS, © Airbus DS, © PlanetObserver (Contains Copernicus Data)';

/** The key of Stadia Maps, set for the production build: localhost needs none. */
const stadiaMapsKey: string | undefined = import.meta.env?.PUBLIC_STADIA_MAPS_KEY;

/** The imagery of Stadia Maps, without labels, in tiles of 512 pixels. */
const fallbackUrl = xyz(
    'https://tiles.stadiamaps.com/data/imagery/{z}/{x}/{y}.jpg' +
        (stadiaMapsKey ? `?api_key=${stadiaMapsKey}` : '')
);

/**
 * Whether the tile of 512 pixels of the fallback is seen somewhere: whether one of the four
 * tiles of 256 pixels of the open imagery that it covers, one zoom level above, needs it.
 */
export async function fallbackNeeded(
    z: number,
    x: number,
    y: number,
    tiles: CountryTiles = fetchCountryTile
): Promise<boolean> {
    const plans = await Promise.all(
        [0, 1, 2, 3].map((i) => planTile(z + 1, 2 * x + (i % 2), 2 * y + (i >> 1), tiles))
    );
    return plans.some((plan) => plan.fallback && z + 1 > world.maxzoom);
}

export async function loadFallbackTile(
    z: number,
    x: number,
    y: number,
    signal: AbortSignal
): Promise<ArrayBuffer | ImageBitmap> {
    if (!commercialFallback || !(await fallbackNeeded(z, x, y))) return transparentTile();
    const response = await fetch(fallbackUrl(z, x, y), { signal });
    if (!response.ok) throw new Error(`No imagery for tile ${z}/${x}/${y}: ${response.status}`);
    return await response.arrayBuffer();
}

// The credits of the imagery in view

type TileId = { z: number; x: number; y: number };

/**
 * The credits of the imagery of the tiles of 256 pixels, for the layer of the open imagery and
 * for the fallback. The fallback is credited above zoom 12 even where the countries cover
 * everything, as it also stands in for what their sources do not give. Without it, the imagery of
 * the whole world stands in for it.
 */
export async function attributionsOf(
    tilesInView: TileId[],
    tiles: CountryTiles = fetchCountryTile
): Promise<{ open: string; fallback: string }> {
    const above = tilesInView.filter(({ z }) => z > world.maxzoom);
    const plans = await Promise.all(above.map(({ z, x, y }) => planTile(z, x, y, tiles)));
    const used = plans.flatMap((plan) => [...plan.parts, ...plan.seas].map((part) => part.source));
    const worldUsed =
        above.length < tilesInView.length ||
        (!commercialFallback && above.length > 0) ||
        plans.some((plan) => plan.world !== 'none');
    if (worldUsed) used.push(world);
    return {
        open: creditsOf(used),
        fallback: above.length > 0 && commercialFallback ? fallbackAttribution : '',
    };
}

/** MapLibre copies the credit of the style to the source, but leaves it out of its type. */
type CreditedSource = maplibregl.RasterTileSource & { attribution?: string };

/**
 * Changes the credit of the source without reloading it: the attribution control reads it from
 * the source, not from the style, each time a source tells that its metadata is there.
 */
function setAttribution(source: CreditedSource, attribution: string) {
    if ((source.attribution ?? '') === attribution) return;
    source.attribution = attribution;
    source.fire(new maplibregl.MapSourceDataEvent('data', { sourceDataType: 'metadata' }));
}

/**
 * Keeps the credits of the open satellite basemap to those of the imagery in view. Its style has
 * none: nothing is credited until they are known.
 */
export function trackOpenSatelliteAttribution(map: maplibregl.Map) {
    /** The ids of the sources of the basemap, by protocol, once they have been on the map. */
    const sourceIds = new Map<string, string>();
    const usesProtocol = (tiles: string[] | undefined, protocol: string) =>
        !!tiles?.some((url) => url.startsWith(`${protocol}://`));
    const sourceOf = (protocol: string) => {
        const id = sourceIds.get(protocol);
        const source = id === undefined ? undefined : map.getSource<CreditedSource>(id);
        // another basemap can have a source with the same id
        return source && usesProtocol(source.tiles, protocol) ? source : undefined;
    };

    let lastUpdate = 0;
    const update = async () => {
        const current = ++lastUpdate;
        const open = sourceOf(OPEN_SATELLITE_PROTOCOL);
        if (!open) return;
        // the same tiles as MapLibre takes for the source, with the relief in 3D
        const options = {
            tileSize: open.tileSize,
            minzoom: open.minzoom,
            maxzoom: open.maxzoom,
            roundZoom: open.roundZoom,
            terrain: map.terrain,
        };
        const tilesInView = map.coveringTiles(options).map((tile) => tile.canonical);
        const credits = await attributionsOf(tilesInView);
        // the map has moved or changed its style since
        if (current !== lastUpdate) return;
        setAttribution(open, credits.open);
        const fallback = sourceOf(OPEN_SATELLITE_FALLBACK_PROTOCOL);
        if (fallback) setAttribution(fallback, credits.fallback);
    };
    map.on('moveend', update);
    map.on('resize', update);
    // a source just added, without credit
    map.on('sourcedata', ({ sourceDataType, sourceId, source }) => {
        if (sourceDataType !== 'metadata' || source?.type !== 'raster') return;
        for (const protocol of [OPEN_SATELLITE_PROTOCOL, OPEN_SATELLITE_FALLBACK_PROTOCOL]) {
            if (usesProtocol(source.tiles, protocol)) {
                sourceIds.set(protocol, sourceId);
                update();
            }
        }
    });
}

function tileOf(url: string) {
    const match = url.match(/(\d+)\/(\d+)\/(\d+)$/);
    if (!match) throw new Error(`Invalid tile URL: ${url}`);
    return match.slice(1).map(Number) as [number, number, number];
}

/** With or without the commercial fallback: embedded maps leave it out. */
export function registerOpenSatelliteProtocol(commercialFallback: boolean) {
    useCommercialFallback(commercialFallback);
    maplibregl.addProtocol(OPEN_SATELLITE_PROTOCOL, async (params, abortController) => {
        const [z, x, y] = tileOf(params.url);
        return { data: await loadTile(z, x, y, abortController.signal) };
    });
    maplibregl.addProtocol(OPEN_SATELLITE_FALLBACK_PROTOCOL, async (params, abortController) => {
        const [z, x, y] = tileOf(params.url);
        return { data: await loadFallbackTile(z, x, y, abortController.signal) };
    });
}
