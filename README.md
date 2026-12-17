# Simple Reddit

A userscript that makes Reddit less addictive:

- Reddit's homepage, Popular and All send you to [start.grahamhagenah.com](https://start.grahamhagenah.com)
  ([its repo](https://github.com/grahamhagenah/start-page)), and its search bar is the only way into a
  subreddit or a Reddit search. Typing `reddit.com/r/news`, picking it from history or following a link to
  it lands you there with an empty search bar; you type `news` yourself. The home page tells this script
  where its search is about to go, through the script's own storage, and that one subreddit or search is
  then open in that tab for an hour
- A daily limit, 30 minutes by default (`dailyLimitMinutes`): past it, feeds and search close until tomorrow,
  even in a tab already open, and the home page's search says it's closed. Posts and user pages still open
- Posts and user pages still open directly, so links people send you work
- Covers www., old., new., np. and sh.reddit.com
- A subreddit's feed as a plain terminal-style list in grays: score, title, and a dim line of who, when and how
  many comments. No images or buttons; j/k move and Enter opens. It stops after 25 posts
- A post and its comments the same way: the post's text, then the thread indented by depth with thin guides.
  Click a comment's dim line (or j/k and Enter) to fold its replies. The whole thread loads here, every
  "more replies" and "continue this thread" filled in behind the scenes. A post's [image], [video] or
  [gallery] link, and any picture in a comment, opens right there on click and closes on a second click.
  Reading only: "open on Reddit" shows Reddit's own page for voting or replying,
  and "[ plain ]" comes back
- If Reddit changes its page so the plain view can't find any posts (or a post page has no post) within 5
  seconds, it steps aside for Reddit's own page with a small note, and the home page says the plain view
  needs fixing until it works again. The gate, limits and timers go by addresses and the browser, not
  Reddit's page, so they keep working either way
- Muted image colors, no create-post button, no related communities
- A gentle "time's up" screen after 20 minutes on Reddit, counted the same way as the calendar (idle time doesn't count)
- Keeps a record of time on Reddit per day, which the home page shows as a calendar. It counts time with a
  Reddit tab in view, and stops after 2 minutes without scrolling, clicking or typing (a playing video counts
  as being there), so a tab left open doesn't add up

Settings live in the `CONFIG` block at the top of the script.

## Install

Open the raw script in a browser with a userscript manager (Tampermonkey, Userscripts for Safari):

https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/simple-reddit.user.js

Bump `@version` when pushing changes so installed copies pick up the update.

---

# Hacker News, plain

`hacker-news-plain.user.js` draws Hacker News like Simple Reddit's plain view: monospace text in grays, stories
as a points column with titles and a dim line of who, when, how many comments and the site, and threads
indented by depth, foldable by clicking a comment's dim line. j/k move; on a list Enter opens the story and c
its comments; in a thread Enter folds. "open on HN" shows Hacker News' own page, for voting, replying or
logging in, and "[ plain ]" comes back. Other pages (a user's, login, submit) stay as they are. If it can't
read a page, Hacker News' own page stays.

https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/hacker-news-plain.user.js

---

# New York Times, plain

`nytimes-plain.user.js` draws the New York Times front page and section fronts (World, U.S., Politics and so on)
the same way: each story once, in NYT's order, as its headline, its one-line summary when there is one, and a
dim line of section and reading time, weighted the way NYT weights them: the lead story largest, stories NYT
gives a big headline or a summary in bold, and the rest a quieter, tighter list. No photos, video, ads, games or promos. j/k move and Enter opens.
Articles get the same treatment: the headline, summary, byline and date, then the text as plain paragraphs
at a reading width, with photos as a [photo] link and caption, and ads, asides and embedded widgets left out.
It only rearranges what NYT has put on the page, so the paywall is untouched. "open on NYT" shows NYT's own
page and "[ plain ]" comes back. Other pages (live blogs, interactives, games, cooking) are left as NYT draws
them, and if it can't read a page, NYT's own stays.

https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/nytimes-plain.user.js

---

# LessWrong, plain

`lesswrong-plain.user.js` draws LessWrong the same way. The front page, from LessWrong's own API (so it's
your feed and your front page filters when you're logged in), in three parts the top line jumps between:
Recent (LessWrong's "Recent" tab, leaving out pinned posts like "Welcome to LessWrong!"), quick takes, and your
feed. Posts are a karma column, titles, and a dim line of authors, when and how many comments; a quick take or
a comment from the feed shows its first few lines, which open out when clicked (or o). If the API doesn't
answer, the posts on LessWrong's page stand in for Recent. All Posts is drawn the same way from the page. A post: its title, a dim line of author, when, karma and
reading time, the post as plain text, then the comments indented by depth, foldable by clicking a comment's dim
line; comments LessWrong collapses (usually for low karma) start folded. j/k move; on a list Enter opens a post
and c its comments. Long comments LessWrong cuts short ("read more") stay cut short here, since only that much
is on the page: "open on LW" shows LessWrong's own page (also for voting and replying), and "[ plain ]" comes
back. Other pages are left as they are. It works alongside LessWrong Dark, below, which styles the page underneath.

https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/lesswrong-plain.user.js

---

# LessWrong Dark

`lesswrong-dark.user.js` gives LessWrong a dark theme, keeping photos and diagrams in their real colors. It
turns itself off if LessWrong's own dark theme is already on.

https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/lesswrong-dark.user.js

---

# DuckDuckGo, clean

`duckduckgo-clean.user.js` restyles DuckDuckGo's results in a cleaner, classic search-page style: Arial in
place of DuckDuckGo's own typeface, plain blue titles at regular weight, the site's name over its address in
small gray, gray snippets and more room between results. It hides Search Assist (the AI answer) and its toggle,
Duck.ai, feedback prompts, the privacy reminder, ads and DuckDuckGo's promotions for its own browser and app.
It follows DuckDuckGo's theme, light or dark.

https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/duckduckgo-clean.user.js
