# Simple Reddit

A userscript that makes Reddit less addictive:

- Reddit's homepage, Popular and All send you to [reddit.grahamhagenah.com](https://reddit.grahamhagenah.com)
  ([its repo](https://github.com/grahamhagenah/reddit-home)): a quote, something worth reading each day, and a
  search bar back into Reddit
- Subreddits, posts, search, and user pages still work
- Compact, title-only feeds that stop after 25 posts, with no votes, comment counts, flair or share buttons
- Muted image colors, no create-post button, no related communities
- A gentle "time's up" screen after 20 minutes
- Keeps a record of time on Reddit per day, which the home page shows as a calendar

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
