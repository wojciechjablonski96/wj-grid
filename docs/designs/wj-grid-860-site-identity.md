# wj-grid #860: a documentation site with an identity

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (goldfish, 2026-12-30)
- **Date:** 2026-12-30
- **Issue:** [#860](https://github.com/wojciechjablonski96/wj-grid/issues/860)
- **Amends:** [#297](wj-grid-297-documentation-site.md): the look and the first page, the `Example` component (D2), what the check of
  the site reads (D7), and "one or two examples per page", for the first page only

Paths are relative to `projects/wj-grid-docs`, but `scripts/` and the npm commands are those of the root.

## Overview

The site is the default theme of Starlight with one colour changed. Its first page is a title, a line and an example, and an
example in a guide is about 630 px wide on a screen of 1280 px. Nothing in it says that it belongs to the grid, which has a look
of its own since #854.

This design gives the site the colours of the grid, a mark, a typeface, a first page that shows the grid at work, and wider guides.
The owner saw the first page and one guide on 2026-12-30 and approved them.

## Goals

- The site and the grid look like one product, light and dark.
- A visitor sees what the grid does, and tries it, without leaving the first page.
- The example of a guide is at least 735 px wide in a window of 1280 px, with a scroll bar that takes room.
- On a first visit the sidebar shows "Start", the group of the page and the names of the others, not every page of the site.
- A link to the site shows a picture where it is shared.

## Non-Goals

- What is in the examples, and the browser's own buttons over them: #861.
- The text of the guides, and the addresses of the pages. Neither changes.
- Any comparison with another grid.
- A picture for each page. All of them share one (D6).

## Decisions

### D1. The colours are those of the grid's default look

`src/styles/site.css` gives Starlight's own properties the slate greys and the indigo of #854. Backgrounds, texts, edges and the accent
are copied from `projects/wj-grid/src/core/styles/_tokens.scss`; the others are steps between them, which Starlight's scale asks for.
They are copies because the grid compiles its tokens into its components and exports none to a page without a grid. A comment in
the file says so: when they change there, they are changed here by hand.

The background of a page is the one of the examples (`#fff`, `#1a1b21`), so an example has no visible page of its own.

The colours are set for the screen only (`@media screen`). Starlight prints dark on white from both themes, with a rule that ours would
beat: a guide printed from the dark theme would be pale grey on white.

### D2. The mark is a small grid with a row under the hand

Nine cells on an indigo tile, the last two of the middle row joined and lit. It is one SVG file, used beside the
name and as the favicon: the header reads `public/favicon.svg` too, so there is no second copy. It reads at 16 px and on both
schemes, as it brings its own background.

### D3. The typeface is Hanken Grotesk, served by the site

It comes from the npm package `@fontsource-variable/hanken-grotesk`, so the build puts the files in the site and nothing is asked of
another host (#297, D8). The pages need one file of it, the Latin one. It is under the SIL Open Font License 1.1, whose notice goes
with every copy: `public/licenses/hanken-grotesk.txt` is the `LICENSE` of the package, unchanged.

The examples keep the system font: the grid takes the font of the application, and most start from that one.

### D4. The first page is the grid, then six things it does

From the top: what the grid is for, in one line; the command that installs it, with a button that copies it; links to the first guide,
GitHub and npm; the `overview` example over the whole width; six features, each with a sentence, a link to its guide, and its live
example; what to know before choosing it, with links to the limits. `src/content/docs/index.mdx` holds the example, the features and
the closing list. The features are filters, editing, many rows, columns that move, rows as cards, and colours and sizes.

| Piece                           | What it is                                                                                                                                             |
| :------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/Hero.astro`     | Takes the place of Starlight's hero (`components.Hero`). Shows `Home` on the first page and Starlight's own on the page of an unknown address         |
| `src/components/Home.astro`     | The line, the command, the links                                                                                                                       |
| `src/components/Feature.astro`  | A feature: title, sentence, link, example. Side by side from 60 rem, one over the other below                                                          |
| `src/components/Example.astro`  | Gets `bare`: only the example, without its files and its link to a tab of its own, as the guide has both. It loses its border everywhere: the grid has one, and two were one inside the other       |

The features are the examples that the guides have already, so there is no example more to maintain.

#297 allows one or two examples per page, as many frames may be slow. Here there are seven: one download, and seven running
applications. Measured on 2026-12-30 in Chromium: the whole page weighs 371 kB compressed; with the processor slowed down four times,
the first grid shows after 4.1 s and the last after 4.2 s, no task is longer than 0.3 s, and the page keeps 27 MB. The frames
load lazily, though a desktop browser loads all of them at once. Guides keep to one or two.

Every claim on the page but the licence is one that a guide makes too.

### D5. Guides give their room to the example

The columns at the sides go from 18.75 to 15 rem, and the content may be 60 rem wide instead of 45. Text, lists and headings stop at 44 rem, for
lines that can be read; examples, code and tables take the whole width. At 1280 px an example goes from about 630 to 752 px (737 beside a scroll bar that takes room). Long
names of the reference wrap in the narrower sidebar.

Below 72 rem, where the list of sections goes above the text, code in a table may break anywhere:
`.sl-markdown-content :is(th, td) code { overflow-wrap: anywhere }`. It is on `code` because Starlight sets another value there. Without it a
table of "What is stable" scrolls sideways at 360 px, and has nothing to focus, so in some browsers the keyboard cannot reach
its end.

### D6. One picture for shared links, drawn by a script and committed

`public/share.png` is 1200 × 630, in the light theme: the first page with only the mark, its title and the `overview` example, cut at the
bottom edge. `scripts/share-image.mjs` (`npm run build:share-image`) draws it:

1. It stops with a message if the site is not built, and serves it with `astro preview`, which knows the base path.
2. It opens the first page in Chromium, with the Playwright of the root, and hides the search, the links and the command with a style.
3. It waits for the font and for a row in the frame, then takes the screenshot of a window of 800 × 420 at scale 1.5: the picture is seen small.

It is run by hand when the title, the look or that example changes, and the file is committed. Nothing notices an old picture: the README
of the site says when to draw it. Drawing it in every build would need a browser where the site is published, for a picture that seldom
changes.

`astro.config.mjs` adds `og:image`, `og:image:width`, `og:image:height` and `og:image:alt` to every page. The address is whole, from `SITE` and
`BASE` (`address.mjs`): a relative one is not read. The text is "The Angular data grid you can work without a mouse, over a grid
of people in groups".

### D7. In the sidebar, only "Start" and the group of the page are open

The other groups start closed, and Starlight opens the one that holds the current page. It also remembers, for the visit, what the
reader opened and closed, and that wins. The reference stays last, as one closed group with its five
kinds in it: it is looked up by name, and the search finds names.

### D8. The build checks what it can

`scripts/check-docs.mjs` already checks links. It gets two rules, which turn an invariant of the README and D6 into checks of every build:

- **Nothing comes from another host.** In a page: a `src`, or the `href` of a `<link>`, except `canonical`, `alternate` and `sitemap`, which load
  nothing. In a stylesheet, or in the styles inside a page: a `url(…)` or `@import` that starts with a scheme or `//`; `data:` is free. Links that a reader follows are free too.
  Only attributes of real tags count, so code shown on a page does not. The page and the stylesheets of the
  examples are read too. Message: `<file> loads <address>, from another host`.
- **The picture is there.** When a page has an `og:image`, it is a file of the site, under its public address. Message: `<page> has the picture
  <address>, which is not a file of the site`. A page without one is not a problem of the check: the tag is in the configuration, for all.

`problemsIn(site, examples, base, origin)` gets the public origin as a fourth argument, empty by default, as `base` is.

## Alternatives

- **The system font.** Weighs nothing, and is what makes the site look like any other today.
- **Pictures of the grid on the first page.** Lighter, but they grow old, and nobody can try a picture.
- **No table of contents in the guides.** The example would gain about 200 px more. But the guides are read by section, and the list of
  sections is how a reader sees that there are limits and keys at the end.
- **A picture for each page.** Over 160 files or a browser in the build, for links that are mostly to the first page.

## Files

| File                                                                    | Change                                                       |
| :---------------------------------------------------------------------- | :----------------------------------------------------------- |
| `astro.config.mjs`, `src/styles/site.css`, `package.json` and lock file | D1, D3, D5, D6, D7                                           |
| `public/favicon.svg`, `public/share.png`, `public/licenses/`            | D2, D6, D3                                                   |
| `src/components/`, `src/content/docs/index.mdx`                         | D4                                                           |
| `scripts/check-docs.mjs` and its test, `scripts/share-image.mjs`        | D8, D6; root `package.json` gets `build:share-image`         |
| `README.md`, `docs/development.md`                                      | The first page, `bare`, the checks, when to draw the picture |

## Plan

One pull request after this design, in this order: the rules of D8 with their tests; styles, components and licence; a build; the
picture; its tags; a build again. Merging it puts nothing online: the site is published with the next release
([#790](wj-grid-790-site-online.md)). How a shared link looks can be seen only then.

## Testing

1. `scripts/check-docs.test.mjs`, written first: each rule of D8, with a page or stylesheet that breaks it and one that does not.
2. `npm run build:docs`: links lead where they say. The list of pages in `dist/` is the one of `main`.
3. In Chromium, by script, all the pages, light and dark, at 360, 840 and 1280 px: no sideways scrolling, one `h1`, no request to
   another host, and axe finds nothing against WCAG 2.2 AA but what the README lists as known. In a guide at 1280 px, the width of the
   example.
4. On the first page: Tab and Shift+Tab go through the seven frames and out; the text at 200 %; the copy button; the time and memory of
   D4, again with the final page. Over the long grid the wheel scrolls the grid, as in its guide; the page scrolls beside it.
5. By eye, light and dark: the first page, a guide with tables, a page of the reference, the unknown address, the picture, and a guide
   printed from the dark theme.

Steps 3 to 5 are done once, for this change, as for #297.
