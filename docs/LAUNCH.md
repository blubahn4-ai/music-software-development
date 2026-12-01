# Launch handoff

Continue this repository. No site, DNS or Search Console change was made in this working copy. Deploy only music-software-development.com.

1. From the signed-in Cloudflare desktop session, create or reuse a Free Pages project for this domain. Connect only this GitHub repository. Set branch main, build command `npm run build`, output `dist`, Node 22+, and no framework preset. Leave SITE_INDEXING unset initially. Test the Pages deployment before changing delegation.
2. Export the GoDaddy DNS zone and record current DNSSEC/DS status. Add only this domain to Cloudflare and reconcile imported records against the export, including mail, verification and forwarding records. Confirm DNSSEC and DS handling before changing nameservers. Move delegation at GoDaddy to the names shown for this zone. Verify authoritative results and existing records before and after. Do not use nameservers copied from another property.
3. After Cloudflare confirms the zone active, attach apex and www in Pages, wait for certificates, enable HTTP to HTTPS, and create a www-to-apex permanent redirect preserving path and query. Redirect the production pages.dev hostname to the canonical domain or confirm the host-specific noindex header. Keep preview variables unset.
4. Verify HTTP/HTTPS apex and www, TLS, all four legacy redirects, a true unknown-path 404, browser playback and MIDI download. The preview robots response should disallow all. When ready to launch, set SITE_INDEXING=approved for production, redeploy and verify the apex robots and XML sitemap, self-canonicals, and noindex on Pages aliases.
5. Add the Search Console Domain property for music-software-development.com. Add only its Google-provided TXT record to authoritative DNS and verify. Record the first available Performance, Pages, Links and Manual Actions data, then submit sitemap.xml after checking it over HTTPS. Check the homepage and the three legacy destinations with URL Inspection. Use the baseline in SEO-BASELINE.md.

References: [Pages Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/), [custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/), [Pages limits](https://developers.cloudflare.com/pages/platform/limits/), [Search Console domain properties](https://support.google.com/webmasters/answer/34592).

## Verified on December 1, 2026

- `npm test` passed 2/2, including the exported MIDI header, tempo and delta bytes. Both build modes emitted 11 pages including 404. The indexed build emitted 10 sitemap entries with the clean canonical paths. The default build remained noindex.
- Local Chromium at 360 px passed all 10 content pages without horizontal overflow or JavaScript errors. MIDI 60 displayed C4 and 261.63 Hz, tone playback ran, sequencer play/stop worked, and the browser downloaded a file with the Standard MIDI File header. Edge redirect and TLS checks remain pending a hosted deployment.
- Google public DNS returned GoDaddy nameservers ns19/ns20.domaincontrol.com and apex A records 15.197.148.33 and 3.33.130.190. No apex AAAA, MX, TXT or DS was returned. The HTTPS probe returned 503 from this environment. Use the registrar zone export for full record reconciliation.
- Cloudflare account access remains unavailable in this app. No hosting project, DNS write or Search Console property was created here. Continue through the authorized desktop session.
