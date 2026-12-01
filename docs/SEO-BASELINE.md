# Expired-domain experiment baseline — December 1, 2026

Owner-reported acquisition cost: $13.19 at GoDaddy. Additional spend: $0. Public DNS returned ns19.domaincontrol.com and ns20.domaincontrol.com. Search-result sampling surfaced an expired-domain vendor listing but no current first-party pages for the domain; this sample cannot establish indexed URL count. Search Console impressions, clicks, CTR, average position, index count, Search Console backlinks and manual-action status are unmeasured. Historical traffic and revenue are unknown.

The [vendor listing](https://www.continental.net/expiring-domains/domain/music-software-development.com/) reported DR 18, approximately 1,000 links and 738 referring domains in a dated search snapshot. Those are third-party estimates, not current verified link counts or traffic. Two distinct referring hosts were identified from visible links, one university source and one historic product source.

| Historical URL | Evidence | Initial response |
| --- | --- | --- |
| / | Wayback homepage captures 2012-07-14, 2014-12-21, 2019-12-31 and 2022-11-26 identify the music-development site | 200 with original hub |
| /index.html | Linked from the 2014 and 2022 home captures | 301 to / |
| /midi-tutorial.html | Homepage links and 2022-10-07 capture identifies a programmer MIDI tutorial | 301 to /midi-tutorial/ with original tutorial |
| /music-data-structures.html | Homepage links, 2022-11-28 capture, and [UCL computer-music reading list](https://ucl.rl.talis.com/lists/54F48B4B-7ECD-DC3E-2820-54098ABAFB44/bibliography.html?style=oscola) | 301 to /music-data-structures/ with original guide |
| /music-sdk.html | Homepage links and [Arpege Music SDK page](https://www.arpegemusic.com/music-sdk.htm) referencing the historical product URL | 301 to /music-sdk/ with pointer to original vendor and independently written SDK guide |
| Unknown or unrelated historical paths | No verified equivalent | 404 |

The archived [2019 homepage](https://web.archive.org/web/20191231161353/http://www.music-software-development.com/) and [2022 homepage](https://web.archive.org/web/20221126182635/http://music-software-development.com/) confirm the three topic paths. The December 2025 archived home contained unrelated adult spam. No archival text, images, software or spam was republished. Wayback CDX and Common Crawl index inventory requests timed out. The inventory and verified backlink sample are partial. Publication of replacements is pending hosting.

Record launch date and the first Search Console data date. Export Search Console performance at day 7, 28 and 90, by page and query, tracking impressions, clicks, CTR and position for the restored destinations and new tools. Record indexed pages, sitemap discovery, external linking pages and manual actions separately. Treat unavailable values as missing. If the Links report or crawl evidence reveals another relevant predecessor URL, verify its archived intent before adding a specific redirect or original replacement. Track any observed referral traffic separately when a first-party source is available.

## Follow-up evidence

- A third referring host, GitHub, is verified in the [go-midi README](https://github.com/matthewfritz/go-midi/blob/master/README.md). It links directly to /midi-tutorial.html and describes the tutorial as a MIDI 1.0 programming resource. That URL already has a targeted 301 in the build.
- Rechecked the 2019 homepage markup and restored its four fragment destinations on the current homepage. /index.html#L001 (MIDI programming) leads readers to the MIDI tutorial, #L002 (audio programming) to Web Audio timing, #L003 (music notation structure) to a new original MusicXML guide, and #L004 (Music Notation Library) to the SDK guide with its original vendor pointer. Cloudflare must still be checked with the legacy /index.html redirect and browser fragment navigation.
- The archived MIDI tutorial links back to the already mapped pages. No additional standalone historic path reached the evidence threshold on this pass, so no speculative redirects were added.
