<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="website/static/logo-dark.svg">
    <img alt="Logo of gpx.studio." src="website/static/logo.svg" width="80%">
  </picture>
</p>

[**gpx.studio**](https://gpx.studio) is an online tool for creating and editing GPX files.

![gpx.studio screenshot](website/src/lib/assets/img/docs/getting-started/interface.webp)

<p align="center">
    The commercial satellite imagery in <b>gpx.studio</b> is provided by <a href="https://stadiamaps.com">Stadia Maps</a>.
</p>

<p align="center">
    <a href="https://stadiamaps.com">
        <picture>
            <source media="(prefers-color-scheme: dark)" srcset="website/static/stadiamaps-dark.svg">
            <img alt="Logo of Stadia Maps." src="website/static/stadiamaps.svg" height="64">
        </picture>
    </a>
</p>

## Contributing

Please create an issue if you find a bug or have a feature request.

Code contributions are also welcome. However, except for obvious bug fixes, please open an issue first to discuss the changes you would like to make.

## Translation

The website is translated by volunteers on a collaborative translation platform.
You can help complete and improve the translations by joining the [Crowdin project](https://crowdin.com/project/gpxstudio).
If you would like to start the translation in a new language, please contact me or create an issue.

Any help is greatly appreciated!

## Development

The code is split into four parts:

- `gpx-rs`: a Rust library for parsing and manipulating GPX files (the engine), and the interface to it that the next two share (`gpx_engine::api`),
- `wasm`: the engine for the browser, compiled to WebAssembly,
- `tauri`: the desktop app, which runs the engine natively,
- `website`: the website itself, which is a [SvelteKit](https://kit.svelte.dev/) application. It also is the UI of the desktop app.

You will need [Node.js](https://nodejs.org/), [Rust](https://rustup.rs/) and [wasm-pack](https://rustwasm.github.io/wasm-pack/) to build and run the website. See [`tauri`](tauri/README.md) for the desktop app.

### Building the WebAssembly engine

```bash
cd wasm
wasm-pack build --target bundler
```

### Running the website

```bash
cd website
npm install
npm run dev
```

### Testing

Each part has its own tests:

```bash
cargo test                                # the engine (gpx-rs), from the root of the repository
(cd wasm && wasm-pack test --node)        # the WebAssembly bindings
npm test --prefix website                 # the website, once the WebAssembly engine is built
```

See [`tauri`](tauri/README.md) for the tests of the desktop app.

## Credits

This project has been made possible thanks to the following open source projects and services:

- Development:
    - [Svelte](https://github.com/sveltejs/svelte) and [SvelteKit](https://github.com/sveltejs/kit) — seamless development experience
    - [MDsveX](https://github.com/pngwn/MDsveX) — allowing a Markdown-based documentation
    - [Tauri](https://github.com/tauri-apps/tauri) – making a desktop app possible
- Design:
    - [shadcn-svelte](https://github.com/huntabyte/shadcn-svelte) — beautiful components
    - [@lucide/svelte](https://github.com/lucide-icons/lucide/tree/main/packages/svelte) — beautiful icons
    - [tailwindcss](https://github.com/tailwindlabs/tailwindcss) — easy styling
    - [Chart.js](https://github.com/chartjs/Chart.js) — beautiful and fast charts
- Logic:
    - [SortableJS](https://github.com/SortableJS/Sortable) — creating a sortable file tree
- Mapping:
    - [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) — beautiful and fast interactive map rendering
    - [GraphHopper](https://github.com/graphhopper/graphhopper) — powerful routing engine
    - [OpenStreetMap](https://www.openstreetmap.org) — open map data used by most of the map layers, and by the routing engine
    - [Mapterhorn](https://github.com/mapterhorn/mapterhorn) — high-quality open terrain data used by some map layers (including for 3D), and by the routing engine
    - [Stadia Maps](https://stadiamaps.com) — commercial satellite imagery
- Search:
    - [DocSearch](https://github.com/algolia/docsearch) — search engine for the documentation

## Integration

There are several ways to integrate **gpx.studio** into your website or tools:

- **Embedding**: show your GPX files on an interactive map in your website. See the [documentation](https://gpx.studio/help/integration) to configure the map and generate the HTML code.
- **Map object**: `window._map` gives access to the [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) map instance.
- **Extension API**: `window.gpxstudio` lets browser extensions add map overlays that appear in the layer menu like built-in ones. See [`extension-api.ts`](website/src/lib/components/map/layer-control/extension-api.ts) for the reference.

To be notified about changes that may affect your integration, subscribe to [this discussion](https://github.com/gpxstudio/gpx.studio/discussions/410).

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
