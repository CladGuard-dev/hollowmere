# Keeping the website true to the game

Every release that players can notice does these, in the same branch as the release.

## 1. Add a news post
In `apps/client/src/site/news.ts`, add to the **top** of `NEWS`:

    { title: 'Short name', kind: 'Quest update', date: 'YYYY-MM-DD', image: '/site/news-name.webp',
      alt: 'What the picture shows', text: 'One or two plain sentences about what a player can now do.' },

- Only what is live once this release is merged. Never mention the final quest or anything else meant to be found.
- The picture is a real screenshot of the game, 600 × 400, saved as `.webp` in `apps/client/public/site/`.
- For an event that ends, add `until: 'YYYY-MM-DD'`. The post hides itself after that day.
- A post written ahead of its release waits in `UPCOMING`, which is never shown. Move it to `NEWS` in that release,
  after checking the words and date against what actually shipped, and add its picture.
- The home page shows the newest six. Delete posts that are no longer true.

## 2. Bring the how-to-play pages and map up to date
    pnpm build
    cd apps/client && node scripts/site-data.mjs     # lists, numbers, quests, map places and skill count, read from the game
    node e2e/site-icons.mjs                          # only if the guide asks for a new item picture
    node --test test/site-data.test.js               # fails when the pages have gone stale

The quest table, courtyard steps, skills, gear, teleports and map are generated. The words around them in
`content/guide.html` (the wiki's "How to play" pages) are written by hand: read the chapters the release touches. A new skill needs a line in `SKILL_USE`
in `scripts/site-data.mjs`. A secret quest goes in `SECRET` there.

## The wiki (`/wiki`)
Nothing to update by hand: `scripts/wiki-data.mjs` writes every page from the game's data each time the site is built,
so a release that adds an item, creature or quest adds its page. `test/wiki-data.test.js` fails when something new has
no page or no source, when a link breaks, or when the final quest is given away. A new station or unnamed source needs
a line in `scripts/wiki-data.mjs`. Its "How to play" pages are the chapters in `content/guide.html`; `/guide` redirects here.
