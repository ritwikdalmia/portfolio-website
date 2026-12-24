# Ritwik Dalmia · portfolio

A static portfolio site in plain HTML, CSS and JavaScript. There is no build step and no dependency to install.

## What's here

| Path | What it holds |
| --- | --- |
| `index.html` | All of the content: summary, work cards and case studies, experience, metrics and charts, projects, skills, education, writing, contact |
| `assets/css/style.css` | Design tokens (colours, fonts), layout, the recruiter view and the print résumé |
| `assets/js/main.js` | View switch, theme and accent, case-study dialogs, the hero demo, the hero network, count-up numbers, scroll effects, project filters, the corner page bot (Ardy), copy-email |
| `assets/img/favicon.svg` | Browser tab icon |
| `.github/workflows/static.yml` | GitHub Pages deployment through GitHub Actions. Only Option A below needs it. A branch published with "Deploy from a branch" does not carry it. |
| `.nojekyll` | An empty file. It tells GitHub Pages to serve the files as they are when the site is published straight from a branch. |
| `SITE-GUIDE.md` | This guide. It is not called `README.md`, so copying the site into a repository never replaces a README that is already there. |

## Two views

- **Full site** is the default. It adds the work cards, the charts and the project gallery.
- **Recruiter view** shows a summary, experience, engineering metrics, skills, education and writing. Link to it directly by adding `?view=recruiter` to the URL.
- **Both views** list the AI solutions inside the PwC entry. Each name there opens the same case study as its work card, so the case studies can be read from the recruiter view too.
- **Printing** the page (Ctrl/⌘+P) always produces the résumé layout, whichever view is on screen. There is no print button on the site. The AI solutions list is left off the printed page so that it stays at two pages.

The site opens in the light theme. A visitor who switches to dark keeps that choice on their next visit.

## Editing

Each section of `index.html` is marked with a comment such as `<!-- ===== EXPERIENCE ===== -->`.

After changing the CSS or the JavaScript, raise the number after `?v=` on the `style.css` and `main.js` links near the top and bottom of `index.html`. Returning visitors then load the new files instead of a cached copy.

- **A work card**: copy one `<li class="wcard reveal">` block in the WORK section. The picture at the top is an inline SVG drawn with a few shared classes (`s-card`, `s-acc`, `s-mute`, `s-txt`), so it follows the theme and accent colours.
- **Its case study**: each card's "how it works" button names a `<dialog>` through `data-open-case`. The dialogs sit together in the CASE STUDIES block right after the WORK section. Copy a dialog, give it a new `id`, and point the button at it.
- **An AI solution in the PwC entry**: copy one `<li>` in the `solutions` list of the EXPERIENCE section. The name is a button whose `data-open-case` names the case-study dialog to open; the line under it is a one-sentence description. Keep that sentence to about 120 characters so it stays at two lines on a laptop.
- **A real project image instead of a drawing**: put the file in `assets/img/`, then replace the `<svg class="art-svg">…</svg>` inside that card's `wcard-art` with `<img class="art-svg" src="assets/img/your-file.jpg" alt="">`. The Zevar and Zari card uses a drawing of three jewellery products.
- **A chart**: the three charts in the IMPACT section are plain lists. Each bar reads its value from `style="--v:14"` and the list's `--max`, so changing a number changes the bar.
- **Engineering metrics**: each number is one `<li class="metric reveal">`.
- **A new project**: copy one `<li class="project reveal">` block in the PROJECTS section. Set `data-cat` to `comp`, `ml`, `data`, `web` or `oss`, or to several separated by a space (`data-cat="comp ml"`); the filter counts update themselves. End the card with `project-result` (an award), `project-foot` (a link) or `project-note` (plain context).
- **A certification**: add one `<li>` to the Certifications list in the EDUCATION section, newest first. Wrap the name in a link to its badge page when there is one. On screen the list flows in three columns; in print the issuer follows the name on the same line.
- **A new article**: copy one `<li class="post reveal">` block in the WRITING section and change the date, title, one-line description and link. The newest goes first.
- **The Medium posts**: the second list in WRITING shows titles only and has one link to the Medium profile. To make a title clickable, wrap it in a link to the post, the same way the GeeksforGeeks rows do. This list shows on the full site only, not in the recruiter view or in print.
- **A job**: copy one `<li class="job reveal">` block in the EXPERIENCE section. The same block is what prints in the résumé, so keep bullets short. Add `class="no-print"` to anything that should stay off the printed page.
- **Links inside the page** (the menu, "explore my work", "back to top") scroll to their section without adding `#section` to the address bar. To add a menu item, give the section an `id` and add `<a href="#that-id">label</a>` to the `site-nav` block; the script handles the rest.
- **Links to your profiles**: LinkedIn, GitHub, GeeksforGeeks and Medium appear in the CONTACT section, the last two also in the WRITING section, and all four in the `sameAs` list near the top of the file (that list is what search engines read).
- **Default accent colour**: change `data-accent="teal"` on the `<html>` tag to `indigo`, `coral` or `rose`. Visitors can also switch it themselves.
- **Hero demo questions**: edit the `DEMOS` list in `assets/js/main.js`. The data there is made up for illustration.
- **The hero network**: the rotating node graph behind the demo card is drawn on a plain 2D `<canvas>` (`#heroNet`) — no Three.js library or external download. It follows the active theme and accent colours, pauses when scrolled off screen or in a background tab, and stays still when the visitor prefers reduced motion. Delete the `<canvas>` line to remove it.
- **The corner page bot (Ardy)**: lives in the `PAGE BOT` block near the end of `index.html`, hidden unless JavaScript runs and hidden in print (`no-print`). It indexes what is already written on the page (BM25 with simple typo tolerance plus named overview answers) and points visitors to the matching section or case study. There is no LLM and nothing typed leaves the browser. Delete that block to remove it.
- **The résumé PDF**: the two "résumé PDF" buttons (hero and recruiter summary) open a file on Google Drive. To point them somewhere else, change both `href`s. To ship the file with the site instead, add it as `assets/resume.pdf` and use `href="assets/resume.pdf"`.

## Preview locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly from disk also works, except that the address bar cannot show `?view=recruiter` and copy-email falls back to selecting the address.

## Deploy to GitHub Pages

**Option A: a new repository**

1. Copy everything here into the repository root and push to `main`.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. The included workflow publishes the site on every push to `main`.

**Option B: an existing repository, keeping what is in it**

Copy `index.html` and the `assets/` folder into a new subfolder, for example `portfolio/`. Nothing already in the repository is touched, and the site is served at `<your Pages address>/portfolio/`. Every path in the site is relative, so it works from a subfolder as it is. Leave out `.github/` if the repository already deploys to Pages.

**Option C: its own branch in an existing repository**

1. Put `index.html`, `assets/`, `.nojekyll` and this guide at the root of a branch, for example `ritwik-dalmia-portfolio`, and push it. Leave `.github/` out: this route needs no workflow.
2. In the repository, open **Settings → Pages**, set **Source** to **Deploy from a branch**, pick that branch and `/ (root)`, and save.
3. GitHub publishes the branch within a minute or two, and again on every push to it.

A repository has one Pages site. Whatever it was serving before stops being served, though its files stay on their own branch.

Copying into the *root* of the current `portfolio-website` repository's `main` branch is different. `index.html`, `assets/css/style.css` and the workflow file have the same names as files already there, so they would replace them, and the pages of the site that is there now would lose their stylesheet.
