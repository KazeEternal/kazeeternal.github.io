# kazeeternal.github.io

Kyle Peplow's portfolio. Plain HTML, CSS and JavaScript on GitHub Pages; Jekyll (built into GitHub Pages) only handles the blog.

## Views

- **3D view**: a console-style home screen, a ring of section tiles you cycle through. Picked automatically on desktop browsers with WebGL2; works with mouse, keyboard (arrows, Enter, Esc) and controllers (stick or d-pad, A, B, LB/RB, Y to switch views).
- **Classic view**: the Pond-style page. Used on phones, with reduced motion, or when chosen. The button top right switches and remembers the choice. Force one with `?mode=classic` or `?mode=console`; try another time of day with `?hour=21`.

## Writing a blog post

1. Add a Markdown file to `_posts/` named `YYYY-MM-DD-short-title.md`.
2. Start it with:

   ```markdown
   ---
   layout: post
   title: "Your title"
   tags: [AI development]
   ---

   The first paragraph is the teaser shown on the blog list.

   <!-- more -->

   The rest of the post. Normal Markdown: ## headings, lists, `code`, images, links.
   ```

3. Commit and push. GitHub Pages rebuilds in a minute or two; the post shows up on the Blog page, gets its own link, and goes into `feed.xml`.

Tags become the topic list on the left of the Blog page. Suggested ones: `AI development`, `Industry`, `Tools`, `Personal projects`, `Preservation`. Put drafts in `_drafts/` to keep them off the site.

To preview locally: `gem install jekyll jekyll-feed kramdown-parser-gfm`, then `jekyll serve` and open http://localhost:4000. (Opening `index.html` straight from disk won't work; any local web server shows everything except the blog.)

## Editing content

| What | Where |
| --- | --- |
| Projects (cards, order, featured) | `data/projects.json` |
| Project case studies | `content/projects/<id>.html` |
| Game credits | `data/credits.json` |
| Home, History, page text | `js/views.js` |
| Sections and their icons | `SECTIONS` at the top of `js/views.js` |
| Colours, buttons, layout | `css/site.css` |
| The 3D home screen (ring) | `js/hub3d.js` |
| Floating-island hub (not used yet; starting point for a platformer hub world) | `js/hub-island.js` |

## Trophies sync

`.github/workflows/achievements.yml` runs nightly (and on demand from the Actions tab) and writes `data/achievements.json`. Add these in **Settings > Secrets and variables > Actions**; any you leave out is skipped:

| Secret | How to get it |
| --- | --- |
| `STEAM_API_KEY` | https://steamcommunity.com/dev/apikey. Your Steam profile's game details must be public. |
| `PSN_NPSSO` | Sign in at playstation.com, then open https://ca.account.sony.com/api/v1/ssocookie and copy the `npsso` value. Lasts about two months. |
| `XBL_API_KEY` | Sign in at https://xbl.io with your Xbox account and create a key. |

Optional variables (same page, Variables tab): `STEAM_ID` (default `cruxics`), `PSN_NAME` (default `KazeEternal`). Add game titles to `pinned` in `data/achievements.json` to always feature them.
