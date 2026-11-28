# Simple Reddit

A userscript that makes Reddit less addictive:

- Home, Popular, and All are replaced with a quote (via [ZenQuotes](https://zenquotes.io)) and a link to my news page
- Subreddits, posts, search, and user pages still work
- Compact, title-only feeds that stop after 25 posts
- Muted image colors, no create-post button, no related communities
- A gentle "time's up" screen after 20 minutes

Settings live in the `CONFIG` block at the top of the script.

## Install

Open the raw script in a browser with a userscript manager (Tampermonkey, Userscripts for Safari):

https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/simple-reddit.user.js

Bump `@version` when pushing changes so installed copies pick up the update.

---

# LessWrong Dark

`lesswrong-dark.user.js` gives LessWrong a dark theme, keeping photos and diagrams in their real colors. It
turns itself off if LessWrong's own dark theme is already on.

https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/lesswrong-dark.user.js
