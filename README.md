# The Suhba Library

A Digital Waqf — preserving thousands of spiritual discourses for seekers and readers alike.

**Live site:** [suhbalibrary.org](https://suhbalibrary.org)  
**Repository:** [project-ghuraba/suhba-library](https://github.com/project-ghuraba/suhba-library)

The archive holds 4,600+ transcripts of discourses (suhbas), primarily from the Naqshbandi path, by
Shaykh Nāẓim al-Ḥaqqānī, Shaykh Muḥammad ʿĀdil ar-Rabbānī and other mashāyikh. Every discourse has a
permanent, citable page. The site is fully static: no server, no database, no cookies.

---

## What's on the site

| Route | Page |
|---|---|
| `/` | Home: Wisdom of the Day, random quote, search, latest suhbas, On This Day |
| `/suhba/[slug]/` | Individual discourse: transcript, metadata, share bar, related suhbas |
| `/search/` | Full-text search (Pagefind) plus filters by speaker, topic, language, country and date |
| `/archive/` and `/archive/[year]/` | Browse by year, grouped by month (undated suhbas under `/archive/undated/`) |
| `/topics/` and `/topics/[topic]/` | Browse by topic |
| `/speakers/` and `/speakers/[speaker]/` | Speaker biographies and their discourses |
| `/about/`, `/privacy/` | About the archive; privacy notice |
| `/rss.xml`, `/sitemap-index.xml`, `/llms.txt` | Feed, sitemap, AI-crawler guide |
| `/search-index.json`, `/indexes/*.json` | Static JSON indexes used by the filters, quotes and On This Day |

## Stack

| Component | Technology |
|---|---|
| Framework | Astro 5 (static output) |
| Styling | Tailwind CSS v4 (CSS-first, `@theme` in `src/styles/global.css`; no `tailwind.config.*`) |
| Search | Pagefind (post-build static indexing) |
| Hosting | Cloudflare Pages (Direct Upload via `cloudflare/wrangler-action@v3`) |
| DNS / Domain | Cloudflare Registrar |
| Asset Storage | Cloudflare R2 (`r2.suhbalibrary.org`, bucket `suhba-media`) |
| CI/CD | GitHub Actions (6-stage pipeline) |
| Analytics | Cloudflare Web Analytics (cookieless); optional Zaraz events |

## Getting Started

### Prerequisites

- Node.js 22+
- pnpm 9+ (this project uses **pnpm only**, never npm or yarn)

```bash
# Enable pnpm via Corepack (ships with Node.js)
corepack enable
```

### Local Development

```bash
git clone https://github.com/project-ghuraba/suhba-library.git
cd suhba-library
pnpm install
pnpm dev
```

> **Note:** Pagefind search does not work in dev mode — the index is generated at build time.

### Build and preview

```bash
pnpm build
# Runs: astro build → pagefind index generation (postbuild). Output: dist/
# A full build of ~5,000 pages takes around 10 minutes.

pnpm exec wrangler pages dev dist
# Serves dist/ the way Cloudflare Pages does: applies public/_headers,
# real 404s and trailing-slash redirects. (`pnpm preview` works too, but ignores these.)
```

During the build, every discourse `image:` URL is checked against R2. Missing images fall back to the
default hero (`https://r2.suhbalibrary.org/suhbas/suhba_hero_default_v1.jpg`) and the build log prints
how many were missing. To skip the check (e.g. offline), set `SKIP_IMAGE_CHECK=1`.

### Validation scripts

```bash
pnpm validate                       # astro check — frontmatter schema + types (CI Stage 1)
node scripts/check-speakers.mjs     # Warn if a speaker has no bio file (CI Stage 1, non-blocking)
pnpm lint:slugs                     # Detect duplicate slugs (CI Stage 2)
pnpm lint:links                     # Detect broken /suhba/* links (CI Stage 3)
```

---

## Adding a Discourse

1. Create a new `.md` file in `src/content/discourses/`, named `YYYY-MM-DD-short-title.md`
2. Fill in the frontmatter (see below); the body is the transcript in Markdown
3. Upload the hero image to R2 at `suhbas/<slug>.jpg` (optional — the default hero is used if absent)
4. Set `status: "draft"` until reviewed; change to `"published"` to make it live
5. Open a PR to `dev` — CI validates everything automatically

Slugs are **immutable** once published — never rename them.

### Frontmatter

```yaml
---
# Required
title: "Fasting the Three Months"
date: 2026-12-06                         # use 1900-01-01 if the date is unknown (shown as "Undated")
speaker: ["Shaykh Muḥammad ‘Ādil ar-Rabbānī"]   # always an array
location_country: "Türkiye"
language: "en"                           # BCP 47
slug: "2026-12-06-fasting-the-three-months"
status: "published"                      # draft | published | archived
topic: ["Fasting", "Rajab"]              # always an array

# Optional
speaker_full: "Sulṭān ul-Awliyā Mawlānā Shaykh Muḥammad ‘Ādil ar-Rabbānī"
date_hijri: "26 Jumādā al-Ākhir 1448"    # computed (marked "est.") if absent
location_city: "Istanbul"
location_venue: "Akbaba Dergah"
youtube_url: "https://www.youtube.com/watch?v=..."
image: "https://r2.suhbalibrary.org/suhbas/2026-12-06-fasting-the-three-months.jpg"
quotes_verified: ["A human-approved quote…"]   # feeds Wisdom of the Day and Random Quote
transcript_quality: "verified|level 3"
version: 1
edited_at: 2026-12-10                    # shows "Last updated" and sets sitemap lastmod
source: "mawlanasultan.org"
---
```

See `src/content/discourses/2026-12-06-fasting-the-three-months.md` for a full example and
`src/content/config.ts` for the authoritative schema.

### Speaker biographies

One Markdown file per speaker in `src/data/speakers/` (e.g. `shaykh-nazim-al-haqqani.md`), with
`name_full`, `image`, `image_width`, `image_height`, `image_avatar`, `selected_quotes` and `links`
in the frontmatter and the biography as the body.

---

## CI/CD Pipeline

Runs on every push and pull request to `main` and `dev`. Six sequential stages; any failure halts the rest.

| Stage | Name | Description |
|---|---|---|
| 1 | Frontmatter validation | `astro check` (Zod schema) + speaker-profile warning |
| 2 | Duplicate slug detection | Fails if two files share a slug |
| 3 | Broken internal link check | Validates all `/suhba/*` cross-references |
| 4 | Astro static build | Full site + Pagefind index |
| 5 | Lighthouse CI | Performance ≥ 95, Accessibility ≥ 90 on home, a discourse, topics and search |
| 6 | Deploy to Cloudflare Pages | Push to `main` only |

---

## Branch Strategy

| Branch | Purpose |
|---|---|
| `main` | Production — protected; requires PR + CI pass; auto-deploys |
| `dev` | Integration branch; requires CI pass |
| `content/*` | Short-lived content additions |
| `feature/*` | Short-lived feature branches |

---

## Secrets Required (GitHub → Settings → Secrets → Actions, Repository secrets)

| Secret | Purpose |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Deploy to Cloudflare Pages |
| `CLOUDFLARE_ACCOUNT_ID` | Deploy to Cloudflare Pages |

---

## License

Content is made available as a Digital Waqf for non-commercial use.  
Code is [MIT licensed](LICENSE).
