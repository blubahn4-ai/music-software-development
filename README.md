# Music Software Development

Original MIDI and audio programming guides, a MIDI note calculator with tone playback, and a 16-step sequencer that exports a format 0 Standard MIDI File. All tool processing is local to the browser.

Run `npm test` and `npm run build` with Node 22 or newer. Serve `dist` with a static HTTP server. The default build is noindex. Set `SITE_INDEXING=approved` only in the production build to emit the canonical URLs and sitemap.

The static site uses the MIT-licensed Simple.css template by Kev Quirk, vendored with its license under `src/vendor/`. There are no build dependencies, service keys, databases or paid APIs.

See [Cloudflare and Search Console handoff](docs/LAUNCH.md) and [historical URL audit and SEO baseline](docs/SEO-BASELINE.md).
