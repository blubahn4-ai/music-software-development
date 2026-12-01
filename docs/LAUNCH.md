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

## Deployment and SEO recovery follow-up

- Apex HTTPS currently returns parking HTML and sends visitors to /lander in JavaScript. Google Public DNS still shows GoDaddy ns19/ns20.domaincontrol.com. The probe to the proposed Pages hostname returned 503 and does not establish a deployment. No deployment ID or custom-domain certificate was verified.
- This follow-up passed both MIDI unit tests and both builds (12 generated pages, including 404). Output assertions passed for all 11 canonical and sitemap URLs, four redirects, four historic anchors, and the IndexNow key file. The previous 360 px browser acceptance applies to the 10 pages and music tools tested then. Hosted tools, mobile performance and redirect/TLS checks are pending. No DNS or account changes or paid services were used.
- After Search Console verifies the domain, use [Bing Webmaster Tools site import](https://www2.bing.com/webmasters/help/add-and-verify-site-12184f8b) and verify that the sitemap appears. If importing fails, add the HTTPS site directly and use Bing's offered ownership method.
- Set a fresh 32-character hex INDEXNOW_KEY as a production build variable alongside SITE_INDEXING=approved. Run `node -p "require('node:crypto').randomBytes(16).toString('hex')"` to generate the value. The build emits /<key>.txt only on indexable builds. Fetch that file over apex HTTPS and confirm its exact body, then POST the verified canonical URLs to https://api.indexnow.org/indexnow using the [official protocol](https://www.indexnow.org/documentation). Record the HTTP response. No URLs were submitted while parked.
- The existing authorized desktop Cloudflare session is required for provisioning. Export GoDaddy DNS first and limit all actions to this domain. Request the owner's indexing decision once the deployment passes its live checks.

## Final deployment attempt — December 1, 2026

Reviewed main at `2c3523035099ad40502207ebe132b8d255839a75`. The app exposed only a separate cloud Chrome session, with no path to the signed-in Lenovo Edge windows. No Cloudflare connector or configured Wrangler authorization was available. Public DNS still returned `ns19.domaincontrol.com` and `ns20.domaincontrol.com`, and the HTTPS homepage still returned parking HTML that sends visitors to `/lander`. This attempt made no Cloudflare, GoDaddy, or search-platform changes. Use the signed-in desktop session to continue with the existing repository. Live acceptance and indexing submissions remain pending. No additional spending or changes to other sites.


## Cloudflare production deployment — December 1, 2026

- Uploaded the existing static site build to the Cloudflare Pages project `music-software-development`; Pages URL: https://music-software-development.pages.dev/ . This was a direct Pages upload, not a Git-connected automatic deployment.
- GoDaddy DNS management reports Cloudflare as the DNS provider. Cloudflare Pages has both `music-software-development.com` and `www.music-software-development.com` attached. Its dashboard still showed both custom-domain entries as “Initializing” during this check, although the production apex and www hostnames served the site over HTTPS in Edge.
- The Cloudflare redirect rule `www to apex canonical` is enabled as a 301 and preserves the path and query. Verified with the step-sequencer path and `?source=redirect-check`; Edge landed on the apex URL with both intact.
- Verified the legacy `/midi-tutorial.html` route lands on `/midi-tutorial/`, and `/music-sdk.html` lands on `/music-sdk/`. The deployed redirect file also contains `/index.html` → `/` and `/music-data-structures.html` → `/music-data-structures/`.
- The apex homepage, tutorial page and SDK guide loaded in Edge. The note calculator changed MIDI 69/A4/440 Hz to MIDI 60/C4/261.63 Hz. The sequencer played to “Finished.” and created a downloadable MIDI file with the UI reporting “MIDI export created.”
- Production `/robots.txt` returns `Allow: /` and points to the apex `/sitemap.xml`. The sitemap is valid XML and contains 11 canonical apex URLs. The homepage build has a title, description and self-canonical; the build output has self-canonical tags on the indexable pages. The Pages alias response is configured with `X-Robots-Tag: noindex, nofollow`.
- The deployment includes the IndexNow verification key file `/2aca4eef9888b28c749e8900ee8cb1a4.txt`. No IndexNow submission was made, and Bing Webmaster Tools was not configured in this pass.
- Google Search Console was opened in the existing signed-in Google session. The account already lists other properties. Adding the music domain prompted a Cloudflare authorization flow; it was left unapproved rather than grant Google Cloudflare account access. The music property is therefore not yet verified and its sitemap was not submitted to Search Console.
- No contact or inquiry form exists in this site build. The MIDI tools run in the browser and do not create reservations or charges.
- DNS change and deployment involved no additional spending. Cloudflare custom-domain validation should be rechecked until its dashboard entries leave “Initializing”; Search Console verification/submission and Bing/IndexNow submission remain follow-up tasks.


### Additional live checks — December 1, 2026

- Tested `/music-data-structures.html` → `/music-data-structures/` and `/index.html` → `/` in Edge; both landed on the expected destinations. The earlier tests verified `/midi-tutorial.html` and `/music-sdk.html` redirects.
- Opened the production sitemap in Edge and confirmed it lists 11 apex canonical URLs. Opened a made-up path and confirmed the site displays its custom “Page not found” page.
- The www redirect test verified path and query preservation. An Edge test of the homepage, guides, calculator and sequencer showed no browser certificate warning. The Cloudflare Pages custom-domain entries should still be rechecked after their dashboard validation finishes.
