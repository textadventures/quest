This directory contains the source code for the Quest Viva website at [questviva.com](https://questviva.com).

To build and run locally:

```
npm install
npm run dev
```
The site has two channels: questviva.com is built from the stable release branch (`release/6.0`), and beta.questviva.com from `main`. To build the beta site, with its banner and `noindex`:

```
PUBLIC_BETA_SITE=true npm run build
```

See "Docs site" in [docs/release-channels.md](../docs/release-channels.md).

## Playable examples

A page can play one of the games in `public/examples/` with the `QuestDemo` component, in an `.mdx` page:

```mdx
import QuestDemo from "../../../components/QuestDemo.astro";

<QuestDemo src="/examples/cloak_of_darkness.aslx" title="Cloak of Darkness" />
```

The reader clicks **Play this example** to start the game in an iframe of `/demo/`. That page is the player's own `index.html` from a published release on jsDelivr: the npm `beta` tag on the beta site, `latest` on the stable one (`src/demo-page.mjs`). Set `QV_DEMO_PLAYER_VERSION` to build with another release. CI runs `qv check` over every example game, and `qv walkthrough` over each one that has walkthroughs. Give a new example a walkthrough that tries what its page describes, so CI notices when the game stops doing it. Add the page to `tests/e2e/site/quest-demo.spec.mjs` too.
