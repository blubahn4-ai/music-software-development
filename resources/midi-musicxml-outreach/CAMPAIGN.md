# MIDI and MusicXML promotion

December 4, 2026. Focus on useful traffic to the MIDI analyzer, MIDI controller
chart and MusicXML guide. Owner observed early MIDI and MusicXML impressions.
This pass did not measure channel traffic, clicks or ranking changes.

## Results and historical links

| Source | Observed on December 4 | Recovery action |
| --- | --- | --- |
| [go-midi README](https://github.com/matthewfritz/go-midi/blob/master/README.md) | The README still links to the old HTTP www MIDI tutorial. Apex legacy path reached the intended tutorial in Chrome. | The redirect serves readers now. Ask the maintainer whether they want the direct HTTPS URL during their next documentation pass. |
| [Arpege Music SDK](https://www.arpegemusic.com/music-sdk.htm) | Search still surfaced the old HTTP www SDK URL on Arpege's indexed source. The public fetch could not independently load that source in this pass. Live apex legacy path reached the SDK guide. | Reopen the referring page before contacting the vendor. Mention the original Music Notation Library pointer is retained. |
| [UCL computer-music reading list](https://ucl.rl.talis.com/lists/54F48B4B-7ECD-DC3E-2820-54098ABAFB44/bibliography.html?style=oscola) | Repository baseline records the historic structures link. The source could not be independently reopened in this pass. The live legacy structures path reached the corresponding guide. | Confirm the reading-list entry with the module librarian before suggesting an update. |
| [JonDent MIDI CC guide](https://djjondent.blogspot.com/2023/06/midi-cc-guide.html) | Verified the exact linked legacy MIDI tutorial URL in the article's Links section. | Offer a direct HTTPS replacement and the CC 64 chart bookmark if the publisher welcomes suggestions. |
| [Bradley Ross MIDI resources](https://bradleyross.github.io/midi-music/resources.html) | Verified two source anchors on one page, for the historical tutorial and the homepage. The two destinations are served by the existing mappings. | Offer clean HTTPS targets for the next resource-list refresh. |
| [Computer Music Resource MIDI programming](https://computermusicresource.com/) | Prior audit recorded a possible referring page. Searches in this pass did not produce an inspectable link to the exact domain. | Hold until a source and destination are visible. |

In Chrome, the live analyzer loaded its built-in sample and reported **3 tracks,
71 notes, 8.800 seconds**. The MusicXML guide rendered with its complete XML
example. The four legacy paths reached their matching pages:
`index.html` → homepage, `midi-tutorial.html` → `/midi-tutorial/`,
`music-sdk.html` → `/music-sdk/`, and
`music-data-structures.html` → `/music-data-structures/`. The previous production
report independently recorded these as 301s. This pass did not find evidence for
another historical URL that warrants a redirect.

## Directory submission log

| Target | Result | Next action |
| --- | --- | --- |
| [Linkrena](https://linkrena.com/submit) | Attempted one free MIDI File Analyzer submission with the public URL and no email. The form redirected to magic-link sign-in immediately after submit and produced no receipt or listing. | Treat as unsubmitted. Use a project inbox only if this channel is approved. |
| [Ignlab Launch](https://launch.ignlab.net/submit.html) | Free form accepts one homepage and optional email. Browser displayed an anti-spam challenge. No submission sent. | Owner can complete the challenge without entering email. Use the copy below. |
| [NoUploadTools](https://nouploadtools.com/submit) | Free editorial review, strong match for local file processing. Requires a reply email. No submission sent. | Use a verified project inbox if the owner supplies one for this purpose. |
| [JustWebPro](https://justwebpro.com/submit-new-freeware/) | Free Audio & Video directory with mandatory email. No submission sent. | Use the project inbox after verification. |
| [The Tool Directory](https://thetooldirectory.com/submit-a-tool/) | Free reviewed utility listing, requires an email. No submission sent. | Lower priority than NoUploadTools. Keep paid placement unchecked. |
| [The Audio Magazine browser tools](https://www.theaudiomagazine.com/software-platform/web-browser/) | Direct audience fit. Its contact page presented a verification interstitial during research. No submission sent. | Use the editorial contact when accessible, with approval for the email. |
| [Tiny Tool Town](https://www.tinytooltown.com/submit/) and [Tool Commons](https://toolcommons.org/) | Both require open-source tools. Public source is visible, but no project-level license was found in the main README or root LICENSE lookup. The example pack has its own license. No submission sent. | Revisit if Claude adds a confirmed eligible license for the tool. |
| [SoMuch](https://www.somuch.com/submit-links/) | Free entry requires a functioning email and link verification. No submission sent. | Low priority. |

[Hype Star](https://hypestar.org/submit) requires a verification badge on the project site for free listings. That would require a site change. No submission sent.

Directory submissions attempted **1**, accepted **0**. Published listings **0**. External posts and emails **0**. Paid spend **$0**.
Check each directory for an existing listing before sending a single submission.

### Ready-to-submit listing

**Name** Music Software Development  
**Homepage** https://music-software-development.com/  
**Category** Developer Tools  
**Pricing** Free  
**Tags** midi, music, audio, education  
**Tagline** Inspect, play and transpose MIDI files in your browser.  
**Description** Open a MIDI file and inspect tracks, channels, tempo changes and
individual events. Try the built-in sample, export filtered events as CSV, hear
the file in a piano-roll player, or transpose it. MIDI files are processed on
your device. The site also has a searchable MIDI CC chart and a MusicXML guide
for students and developers.

For a directory with a tool-specific URL, use
https://music-software-development.com/tools/midi-file-analyzer/ and the name
**MIDI File Analyzer**. Add the project repository as source when requested.

## Community drafts

Only publish after owner approval and a current rules check. Share once in an
appropriate venue. Disclose affiliation. For existing support threads, answer
the question directly and link only where the rules and context permit.

### Reddit

[r/WeAreTheMusicMakers rules](https://www.reddit.com/r/WeAreTheMusicMakers/wiki/rules/)
restrict promotion to designated threads. Use the current weekly promotion
thread only if it welcomes free tools. [r/midi](https://www.reddit.com/r/midi/)
is a close topical match, but a promotional post requires checking current
rules and, if unclear, asking moderators before linking.

> I work on Music Software Development. If a MIDI export plays back at the
> wrong speed, check whether Track 1 has tempo events before changing your
> session BPM. In the analyzer, load the sample, choose the tempo track, and
> filter for tempo and time signatures. The file stays in your browser. I'd
> welcome examples of confusing exports you can share safely.
> https://music-software-development.com/tools/midi-file-analyzer/

### REAPER and MuseScore

[Cockos REAPER forum](https://forum.cockos.com/) is a fit for an export-debug
walkthrough. Use a relevant MIDI thread with a real question, after confirming
links are permitted. [MuseScore.org](https://musescore.org/en/forum) is a fit
for a MusicXML exchange example. Keep the reply technical and context-specific.

> A quick way to isolate a MIDI export problem is to compare the first
> Set Tempo event and the ticks-per-quarter-note value in both exports.
> If tempo matches, filter for the pitch and channel that play incorrectly,
> then compare the Note On and Note Off ticks. I maintain a browser tool
> that exposes those fields if the thread permits a link.

> For a tie that disappears after round-tripping, check both the playback
> `<tie>` and notation `<tied>` entries. The start belongs to the note
> before the barline and the stop belongs to the matching pitch after it.
> Our small paired MIDI/MusicXML example makes this easy to reproduce.

### MIDI Association forum

[The MIDI Software timing discussion](https://midi.org/community/midi-software/calculate-absolute-time-from-ppq-and-ticks) confirms this is a recurring teaching topic. The existing discussion is old. Use a current question or a permitted resource-sharing thread.

> At 480 ticks per quarter note and 96 BPM, 480 ticks is 625 ms. Use that ratio only within a constant-tempo span. Across a tempo change, add the elapsed time in each span. The paired example in this repository makes the ticks and seconds easy to compare.

### Hacker News

[Show HN guidelines](https://news.ycombinator.com/showhn.html) call for a maker
who worked on the project and is available to answer questions. Use the analyzer
as the submission target after the owner or participating developer approves.

**Title** Show HN: Inspect MIDI tracks, tempo, and raw events in your browser

> This is a small browser MIDI inspector for checking what a DAW actually
> wrote. It reports tick positions and byte offsets, and it can export the
> events you filtered as CSV. The built-in sample is enough to try it. If you
> work on MIDI parsers, which event or header fields would you want surfaced
> first when a file imports differently across two DAWs?

## Education and editorial outreach drafts

These are individual drafts for review. Use a project-branded sender. The
pitch is relevance to the reader or lesson. No reciprocal links, paid links,
attachments, personal contact details or requests for special link attributes.

### UCL module reading-list editor

**Subject** Updated destination for Music Data Structures for Sequencers

Hello, I help maintain Music Software Development. An earlier audit recorded
your UCL computer-music reading list as citing our Music Data Structures page.
If that entry is still in use, its direct destination is below. The guide
covers how sequencers represent events and timing. The original URL also
redirects for existing readers. Thank you for maintaining the list.

https://music-software-development.com/music-data-structures/

### Indiana University Jacobs School, computer-music textbook editor

**Subject** Browser companion for your MIDI controller-change chapter

Hello, your controller-change chapter walks students through the status byte,
controller number and value. Our interactive chart lets them look up a
controller by decimal or hex and copy the corresponding message bytes. If you
maintain a supplemental tools list for the chapter, would you consider it for
the next revision? It opens without sign-up.

https://music-software-development.com/tools/midi-cc-chart/#cc-64

Reference: https://cmtext.com/MIDI/chapter3_controller_change.php

### music21 documentation maintainers

**Subject** Small paired MIDI and MusicXML sample for format comparison

Hello, I was reading Chapter 8 of the music21 User's Guide on parsing MIDI
and MusicXML. We made an original five-second phrase in both formats so
students can compare one sustained MIDI note with two tied MusicXML notes
across a barline. If the example fits any of your teaching references, I'd
be happy to share the two tiny files and expected note timings.

https://music-software-development.com/musicxml-basics/

Reference: https://music21.org/music21docs/usersGuide/usersGuide_08_installingMusicXML.html

### go-midi maintainer

**Subject** Direct HTTPS URL for the MIDI tutorial in your README

Hello, thank you for including our MIDI programming tutorial in go-midi's
resources. The old link now redirects to the updated guide. If you are
refreshing the README, this is the direct address. Readers can also use the
linked analyzer to see event offsets on a sample file.

https://music-software-development.com/midi-tutorial/

### JonDent, MIDI CC guide

**Subject** Updated MIDI tutorial link for your CC guide

Hello, your MIDI CC guide links to our old MIDI programmer tutorial in the
Links section. The original address still redirects. If you refresh that
page, the direct link is below. Your section on the Roland MKS-80 mentions
CC 64. The searchable chart also lets readers open that controller directly.

https://music-software-development.com/midi-tutorial/
https://music-software-development.com/tools/midi-cc-chart/#cc-64

### The Audio Magazine directory editor

**Subject** A free browser MIDI inspector for your software directory

Hello, I saw your Web browser section for permanently free audio tools.
Would the MIDI File Analyzer fit Recording Utilities? It lets a reader inspect
a tempo map and filter MIDI events by track or type, then export CSV. The
built-in sample takes one click. There is no sign-up or file upload.

https://music-software-development.com/tools/midi-file-analyzer/

## YouTube Shorts drafts

Record only original fixtures or the site's own sample. Add captions, zoom into
the relevant control, and put the exact tool link in the video description.

| Short | 0–4 seconds | 4–25 seconds | 25–38 seconds |
| --- | --- | --- | --- |
| **Why did my MIDI export change tempo?** | “Your MIDI export can carry its own tempo.” | Click **Load a sample file**, select the tempo track and filter to tempo, time and key signatures. Point to tick and BPM. | “Check those events before editing every note.” Send viewers to the MIDI analyzer. |
| **One G, two symbols** | “This pitch plays once. Why is it printed twice?” | Show both measures of the original MusicXML fixture, then show MIDI note 67 spanning tick 1920 with one Note On and one Note Off. | “The score needs a tie across the barline. The performance needs a duration.” Send viewers to MusicXML basics and the GitHub examples. |
| **Find your sustain-pedal MIDI message** | “What does your sustain pedal send?” | Open CC 64 in the CC chart and show a channel 1 example for pedal pressed and released. Explain controller number versus controller value. | Show the CC 64 bookmark and point to the chart. |

## Other free distribution and measurement

- Offer the GitHub exercise to relevant instructors, open teaching collections
  and MIDI-library authors whose existing contribution rules allow it. Lead
  with the downloadable pair and expected values.
- Publish one useful troubleshooting walkthrough at a time on a maker-owned
  channel such as DEV Community or a YouTube Short. Use the exact deep link.
  Answer questions and record any published URL after approval.
- Turn the existing plain-text teaching exercise into a course handout when
  an instructor asks for it. Include a single reference to the canonical
  analyzer or MusicXML guide.
- In Search Console, export the date range and page/query breakdown for the
  analyzer, MIDI tutorial, MIDI CC chart, test files and MusicXML guide. Record
  organic clicks separately from directory referrals. Confirm source-specific
  referrals only from data that actually measures them. For YouTube, record
  views, retention and measured link clicks where available. For GitHub, log
  published URLs and visible engagement. Recheck after 7 and 28 days.
