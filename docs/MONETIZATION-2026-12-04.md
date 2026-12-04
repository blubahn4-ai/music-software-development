# Monetization options — December 4, 2026

Nothing described here is active. No ad code, affiliate links, payment processor or subscription has been added, and none should be added without the owner’s approval.

Revenue figures are not estimated, because there is no traffic history to base them on. The rankings below compare options by three things:

- how soon traffic could support them
- the work involved
- running costs

## Constraints that shape the ranking

- **Traffic is very low.** Search Console shows about 60 impressions a day and no clicks yet.
- **Audience.** The audience is mostly developers and technically minded musicians, who often use ad blockers and come to solve one specific problem.
- **No third-party code.** The site’s Content Security Policy (`default-src 'self'`) blocks all third-party scripts. Any ad network or embedded checkout needs a deliberate CSP change.
- **Ad network thresholds:**
  - [Carbon Ads](https://carbonads.net/faq) lists about 10,000 pageviews in the last 30 days as its threshold, and accepts sites by invitation.
  - [EthicalAds](https://www.ethicalads.io/publishers/faq/) requires at least 50,000 pageviews a month. Publishers there report CPMs around $2.50, but that figure is the network’s own guidance, not a measurement for this site.

## Ranked options

| Rank | Option | Revenue potential (relative) | Difficulty | Running cost | When |
| --- | --- | --- | --- | --- | --- |
| 1 | **Paid developer download: “MIDI and MusicXML test suite”** (expanded fixture files with expected results, plus parser checklists) | Low to medium; fits the existing audience | Low: the free files already exist and are generated and tested from code | Payment platform fees only, per sale (e.g. Lemon Squeezy, Gumroad); no monthly fee | Now possible; keep the current free files free |
| 2 | **Premium conversion features**: batch conversion, grand-staff piano split, triplet-aware quantizing, MIDI merge | Medium once converter traffic exists | Medium; could stay client-side with a licence key | Per-sale fees; no servers if kept client-side | After the converters show steady traffic (e.g. 30-day target met) |
| 3 | **Affiliate links on gear-relevant pages** (MIDI controllers on Web MIDI pages, notation software on MusicXML pages, plug-ins on synth pages) | Low; developer intent is not buying intent | Low | None | Any time, on a few pages, clearly disclosed |
| 4 | **Commercial licence for the code** (the parser, converters and test files as an npm package under a dual licence) | Low to medium, irregular | Medium (packaging, docs, support) | None beyond time | After external links or GitHub interest appear |
| 5 | **Sponsorship or donations** (GitHub Sponsors, Ko-fi) | Low | Very low | None | Any time |
| 6 | **Developer-focused display ads** (Carbon, then EthicalAds) | Low until tens of thousands of monthly pageviews | Low, but needs a CSP change and placement rules | None | Only after the network’s pageview threshold is reached |
| 7 | **Hosted conversion API (subscription)** | Potentially recurring, but unproven demand | High (servers, uptime, abuse prevention, billing) | Ongoing hosting costs | Not recommended before clear demand |
| 8 | **General display ads (AdSense and similar)** | Very low at this traffic | Low | None, but slows pages and adds tracking scripts | Not recommended: hurts the tools’ speed and trust |

## Affiliate programs found

Terms change and differ between networks, so confirm current terms before joining. These figures come from third-party listings, not the merchants:

| Program | Fit | Notes |
| --- | --- | --- |
| **[Plugin Boutique](https://help.pluginboutique.com/hc/en-us/articles/6232502500756-Do-you-have-an-affiliate-program)** | Plug-ins on synth and Web Audio pages | Has a program for music websites. No commission rate was found in public results. |
| **Sweetwater** | MIDI controllers and interfaces | Listings disagree, so check the network’s current terms before relying on any figure: [RevShare](https://www.revshare.so/programs/advertiser/sweetwater) lists 1.6% of a first purchase with a 30-day cookie; [FlexOffers](https://www.flexoffers.com/affiliate-programs/sweetwater-sound-affiliate-program/) lists a 14-day cookie; others list per-click models. |
| **Notation software** (Dorico, Sibelius, Finale successors, Flat) | MusicXML pages | Not researched in detail yet. Several have partner programs; check each vendor directly. |

## Recommendation

1. **Next 30 days:** monetize nothing. Put the effort into reaching the traffic targets in [the research plan](SEO-RESEARCH-2026-12-04.md#growth-targets). Monetizing tiny traffic earns nothing and risks the site’s clean, fast, script-free character, which is a ranking and trust asset.
2. **When the converters show steady use:** add option 1, the paid test-suite download, and design option 2, the premium conversion features. Both fit what the audience came for, and neither needs a server.
3. **Add affiliate links (option 3) only where they genuinely help a reader:**
   - “Which MIDI keyboard works with Web MIDI”
   - “Which notation program to open your MusicXML in”

   Disclose them on the page.
4. **Revisit display ads (option 6)** only after analytics show the network’s pageview threshold is met.
