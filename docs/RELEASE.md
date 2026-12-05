# Release process

Production is the existing Cloudflare Pages project **`music-software-development`** (Direct Upload, production branch `main`), serving `music-software-development.com`. Direct Upload projects cannot be switched to Cloudflare's Git integration, so GitHub Actions builds and uploads instead. **Never create a second Pages project for this site.**

## How a change ships

1. Open a pull request. `.github/workflows/release.yml` runs `npm test`, checks that the default build is noindex, and builds the production site (`SITE_INDEXING=approved`, IndexNow key). The production `dist` is attached to the run as an artifact for inspection.
2. Merge to `main`. The same workflow runs again, then:
   - deploys that exact production build with `wrangler pages deploy dist --project-name=music-software-development --branch=main` (Wrangler pinned to 4.163.0);
   - runs `node scripts/verify-production.mjs --wait 120`, which checks every page (200, self-canonical, indexable), sitemap contents, robots.txt, the IndexNow key file, the four legacy redirects, a real 404, www → apex with path and query, `X-Robots-Tag: noindex` on the pages.dev alias and on this deployment's own `<hash>.music-software-development.pages.dev` address (the deploy step passes it as `--deployment-url`), no noindex header on production, a synthetic usage count when `USAGE_DB` is bound, the CSP header, every page's scripts and styles, and every generated download.
   - submits every sitemap URL to IndexNow with `node scripts/submit-indexnow.mjs dist` (Bing, Yandex, Seznam, Naver and other IndexNow engines). It first checks that the live key file matches, and the step is `continue-on-error`, so an IndexNow refusal is visible in the log but never fails a deploy. Google does not use IndexNow; it reads the sitemap listed in robots.txt.
   - `wrangler pages deploy` also bundles `functions/` (the `/api/usage` counter, see `docs/USAGE-COUNTING.md`); Wrangler limits Functions to that route, so static pages never invoke it. The verifier prints whether counting storage (the D1 binding `USAGE_DB`) is active, without failing the release.
3. If verification fails, the run fails. Roll back in the Cloudflare dashboard (Workers & Pages → music-software-development → Deployments → previous production deployment → Rollback), fix, and merge again.

Manual run: Actions → release → Run workflow (deploys the current `main`).

## One-time setup (owner)

Add a repository secret `CLOUDFLARE_API_TOKEN` (GitHub → Settings → Secrets and variables → Actions → New repository secret):

- Cloudflare dashboard → My Profile → API Tokens → Create Token → Custom token.
- Permissions: **Account → Cloudflare Pages → Edit** only.
- Account resources: the account that owns `music-software-development`.
- No zone permissions are needed. DNS is not touched by releases.

Optional: create a GitHub environment named `production` with required reviewers if you want to approve each deploy.

The account ID and IndexNow key in the workflow are not secrets (the key is served publicly at `/<key>.txt` by design).

## Local commands

```sh
npm test                                   # unit, library and site-integrity tests
npm run build                              # default build: noindex everywhere, no sitemap
SITE_INDEXING=approved INDEXNOW_KEY=2aca4eef9888b28c749e8900ee8cb1a4 npm run build   # production build
node scripts/verify-production.mjs         # check the live site against this repository
```

## What a release must never change

- `SITE_INDEXING=approved` and the IndexNow key in production builds.
- The four redirects in `build.mjs` (`REDIRECTS`) and the `#L001`–`#L004` homepage fragments (see `docs/SEO-BASELINE.md`).
- DNS records, Search Console and Bing verification records. Releases only upload static files.
