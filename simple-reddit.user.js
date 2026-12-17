// ==UserScript==
// @name         Simple Reddit (Philosophical Minimalism with Linked Authors + User Pages)
// @namespace    http://tampermonkey.net/
// @version      5.20
// @updateURL    https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/simple-reddit.user.js
// @downloadURL  https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/simple-reddit.user.js
// @description  Reddit's feeds and search open only from start.grahamhagenah.com; compact title-only feeds; muted images, capped feeds, session timer; tracks Reddit time for the calendar there
// @match        https://www.reddit.com/*
// @match        https://reddit.com/*
// @match        https://old.reddit.com/*
// @match        https://new.reddit.com/*
// @match        https://np.reddit.com/*
// @match        https://sh.reddit.com/*
// @match        https://start.grahamhagenah.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-start
// ==/UserScript==

(function () {
    "use strict";

    // =====================================================================
    // SETTINGS: tweak these
    // =====================================================================
    const CONFIG = {
        homeUrl: "https://start.grahamhagenah.com/", // where Reddit's homepage, Popular and All send you
        imageSaturation: 0.2,     // 0 = full grayscale, 1 = normal color
        maxPostsPerFeed: 25,      // stop the feed after this many posts (0 = no limit)
        sessionLimitMinutes: 20,  // show a "time's up" screen after this long (0 = off)
        dailyLimitMinutes: 30,    // past this much today, feeds and search close until tomorrow (0 = off)
        snoozeMinutes: 5,         // how long "a few more minutes" lasts
        sessionGapMinutes: 30,    // away this long = new session, timer resets
        keepUsageDays: 400,       // how far back the time-per-day record goes
        idleMinutes: 2,           // no scrolling, clicking or typing this long = away; stops counting
    };

    // =====================================================================
    // TIME ON REDDIT, PER DAY: { "YYYY-MM-DD": milliseconds }
    // Kept in Tampermonkey's storage, which this script can read on any site
    // it runs on, so the calendar on the home page can show it.
    // =====================================================================
    const USAGE_KEY = "usageByDay";

    function dayKey(date = new Date()) {
        const pad = (n) => String(n).padStart(2, "0");
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    // A way into Reddit from the home page's search bar. The home page announces where it's about to go
    // with a "reddit-go" event; this script, running there too, writes it down in its own storage, which
    // the page itself can't reach, and the script on Reddit takes it up on arrival. A minute to arrive.
    const GO_KEY = "comingFromHome";
    const GO_SECONDS = 60;

    // --- On the home page: hand the record over for the calendar, and note where its search goes ---
    if (window.location.hostname === new URL(CONFIG.homeUrl).hostname) {
        document.addEventListener("reddit-go", (event) => {
            if (typeof event.detail === "string") GM_setValue(GO_KEY, { url: event.detail, until: Date.now() + GO_SECONDS * 1000 });
        });
        const handOver = () => {
            if (!document.documentElement) return;
            document.documentElement.dataset.redditUsage = JSON.stringify(GM_getValue(USAGE_KEY, {}));
            document.documentElement.dataset.redditLimit = String(CONFIG.dailyLimitMinutes);
            document.documentElement.dataset.redditPlainProblem = JSON.stringify(GM_getValue("plainViewProblem", null));
            document.dispatchEvent(new Event("reddit-usage"));
        };
        // Now if the page has started, and again once it's loaded, whichever way the script was injected
        handOver();
        document.addEventListener("DOMContentLoaded", handOver);
        return;
    }

    // --- Pages that are allowed through. Everything else (the home feed, Popular, All,
    //     Explore…) sends you to the home page instead. ---
    const ALLOWED_PATHS = [
        /^\/r\/(?!popular\/?$|all\/?$)[^/]+/,  // subreddits + posts (not r/popular or r/all)
        /^\/(user|u)\/[^/]+/,                  // user pages
        /^\/comments\//,                       // short post links, which Reddit forwards to the post
        /^\/(gallery|media)\b/,                // a post's pictures opened on their own
        /^\/(login|register|account|settings|prefs|message|notifications|chat)\b/, // your account
    ];

    // --- Subreddit feeds and Reddit search open only by way of the home page. Typing a subreddit's
    //     address, picking it from history, or following a link to it lands on the home page, where you
    //     type where you want to go. Arriving from the home page's search gives this tab a pass to that
    //     subreddit, or that search, for a while. Posts and user pages open directly. ---
    const PASS_KEY = "subredditPasses";
    const PASS_MINUTES = 60;

    // A search's pass is for its words, so changing them on Reddit means going back to the home page
    function searchKey() {
        if (!/^\/search\/?$/.test(window.location.pathname)) return null;
        const q = (new URLSearchParams(window.location.search).get("q") || "").trim().toLowerCase();
        return `search:${q}`;
    }

    function feedSubreddit() {
        const m = window.location.pathname.match(/^\/r\/([^/]+)(\/[^/]*)?\/?$/);
        return m && m[2] !== "/comments" ? m[1].toLowerCase() : null;
    }

    function passes() {
        try {
            return JSON.parse(sessionStorage.getItem(PASS_KEY) || "{}");
        } catch {
            return {};
        }
    }

    function hasPass(sub) {
        return (passes()[sub] || 0) > Date.now();
    }

    function grantPass(sub) {
        const all = passes();
        all[sub] = Date.now() + PASS_MINUTES * 60000;
        try {
            sessionStorage.setItem(PASS_KEY, JSON.stringify(all));
        } catch {
            /* storage unavailable: the home page will just ask again */
        }
    }

    // Just arrived from the home page's search? Then this tab gets a pass for where it was headed.
    (function takeUpPassFromHome() {
        const go = GM_getValue(GO_KEY, null);
        if (!go || !go.url || go.until < Date.now()) return;
        let target;
        try { target = new URL(go.url); } catch { return; }
        const here = (path) => path.replace(/\/+$/, "").toLowerCase();
        if (here(target.pathname) !== here(window.location.pathname)) return;
        GM_setValue(GO_KEY, null);  // used up
        const sub = feedSubreddit();
        if (sub) grantPass(sub);
        else if (searchKey()) grantPass(searchKey());
    })();

    // Past the day's limit, feeds and search close until tomorrow, even in a tab already let in. Posts and
    // user pages still open, so links people send you keep working.
    function overDailyLimit() {
        if (!CONFIG.dailyLimitMinutes) return false;
        return (GM_getValue(USAGE_KEY, {})[dayKey()] || 0) >= CONFIG.dailyLimitMinutes * 60000;
    }

    function isAllowedPage() {
        const search = searchKey();
        if (search) return hasPass(search) && !overDailyLimit();
        if (!ALLOWED_PATHS.some((re) => re.test(window.location.pathname))) return false;
        const sub = feedSubreddit();
        return !sub || (hasPass(sub) && !overDailyLimit());
    }

    // Where a page that isn't allowed goes: the home page. It shows its Reddit search only when it's come from
    // Reddit: ?reddit says so, and ?r= also says a subreddit was asked for, so it can have the search bar ready,
    // though it's left for you to type in.
    const HOME_FROM_REDDIT = `${CONFIG.homeUrl}?reddit`;
    function homeFor() {
        const sub = feedSubreddit();
        return sub && sub !== "all" && sub !== "popular" ? `${CONFIG.homeUrl}?r=${encodeURIComponent(sub)}` : HOME_FROM_REDDIT;
    }

    // Leave before anything draws, so the feed never flashes up
    if (!isAllowedPage()) {
        window.location.replace(homeFor());
        return;
    }

    // A subreddit's bare address shows Reddit's own default order ("Best" for a signed-in account), though
    // the feed marks "hot". Go to /hot/ itself, so the posts shown and the sort marked agree.
    function hotAddress() {
        return /^\/r\/[^/]+\/?$/.test(window.location.pathname)
            ? window.location.pathname.replace(/\/?$/, "/hot/") + window.location.search + window.location.hash
            : null;
    }

    if (hotAddress()) {
        window.location.replace(hotAddress());
        return;
    }

    // --- Inject CSS ---
    const style = document.createElement("style");
    style.textContent = `
        /* Compact feed: titles only. Images, video, galleries, link previews,
           and text previews are hidden in feeds and show up once you open the post. */
        shreddit-feed shreddit-post [slot="post-media-container"],
        shreddit-feed shreddit-post [slot="text-body"],
        shreddit-feed shreddit-post shreddit-aspect-ratio,
        shreddit-feed shreddit-post gallery-carousel,
        shreddit-feed shreddit-post shreddit-player,
        shreddit-feed shreddit-post shreddit-player-2,
        shreddit-feed shreddit-post shreddit-embed,
        shreddit-feed shreddit-post faceplate-tracker[source="post_lightbox"],
        shreddit-feed shreddit-post img:not(.shreddit-subreddit-icon__icon),
        shreddit-feed shreddit-post video {
            display: none !important;
        }

        /* Bigger, more readable post titles */
        shreddit-feed shreddit-post [slot="title"],
        shreddit-feed a[id^="post-title-"] {
            font-size: 1.3rem !important;
            line-height: 1.35 !important;
            font-weight: 600 !important;
        }

        h1[slot="title"],
        h1[id^="post-title-"] {
            font-size: 1.75rem !important;
            line-height: 1.3 !important;
        }

        /* Quieter posts: no flair tags, no "..." menu, no share button */
        shreddit-post-flair,
        shreddit-post a[href*="flair_name"],
        shreddit-post-overflow-menu,
        shreddit-post [slot="overflow-menu"],
        shreddit-post-share-button,
        shreddit-post faceplate-number,
        shreddit-post award-button {
            display: none !important;
        }

        /* Subreddit title flush left: drop the icon that reserves space beside it */
        #subreddit-icon-img-desktop,
        .subreddit-icon-img-desktop,
        [id^="subreddit-icon-img"] {
            display: none !important;
        }

        /* Create post buttons */
        a[href$="/submit"], a[href*="/submit?"], a[href*="/submit/"],
        create-post-entry-point-wrapper,
        faceplate-tracker[noun="create_post"] {
            display: none !important;
        }

        /* Hide the Feed / About tab switcher on subreddit pages */
        .simple-reddit-hidden-tabs {
            display: none !important;
        }

        /* Muted media: color is a big part of what makes the feed grabby */
        img, video, shreddit-player, shreddit-player-2, gallery-carousel, shreddit-aspect-ratio {
            filter: saturate(${CONFIG.imageSaturation}) !important;
        }

        /* Terminal feed: covers Reddit's page on a subreddit's feed (see TERMINAL FEED) */
        html.sr-terminal, html.sr-terminal body { background: #0b0b0b !important; }
        /* Reddit's page under the list: out of sight and out of reach of the mouse, so nothing of it (a fixed
           bar, an invisible layer on desktop) can catch a click meant for the list. It still loads posts. */
        /* Opacity too: a part of the page that sets itself visible (NYT's floating top bar does) can undo the
           hiding it inherits, but not its page's opacity */
        html.sr-terminal body { visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }
        #sr-term {
            position: fixed;
            inset: 0;
            z-index: 2147483000;
            overflow-y: auto;
            overscroll-behavior: contain;
            background: #0b0b0b;
            color: #c9c9c9;
            font: 14px/1.55 ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
            -webkit-font-smoothing: antialiased;
            padding: max(28px, env(safe-area-inset-top)) max(20px, 4vw) 48px;
            outline: none;
        }
        #sr-term a { color: inherit; text-decoration: none; }
        #sr-term .sr-head {
            display: flex;
            align-items: baseline;
            gap: 2.5ch;
            max-width: 88ch;
            margin: 0 auto 18px;
            padding-bottom: 10px;
            border-bottom: 1px dashed #2a2a2a;
            color: #6f6f6f;
        }
        #sr-term .sr-prompt { color: #e6e6e6; }
        #sr-term .sr-back { margin-left: auto; white-space: nowrap; }
        #sr-term .sr-back:hover { color: #e6e6e6; }
        #sr-term .sr-prompt::after { content: "_"; margin-left: .2ch; animation: sr-blink 1.1s steps(1) infinite; }
        #sr-term .sr-sorts { display: flex; gap: 1.5ch; }
        #sr-term .sr-end.sr-spinning { color: #9a9a9a; text-align: left; }
        #sr-term .sr-print li { animation: sr-print .16s ease-out both; animation-delay: calc(var(--i, 0) * 18ms); }
        @keyframes sr-print { from { opacity: 0; transform: translateX(-0.6ch); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { #sr-term .sr-print li { animation: none; } }
        #sr-term .sr-sorts a:hover, #sr-term .sr-home:hover { color: #e6e6e6; }
        #sr-term .sr-sorts .sr-on { color: #e6e6e6; text-decoration: underline; text-underline-offset: 4px; }
        #sr-term .sr-home { margin-left: auto; }
        #sr-term .sr-button { padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
        #sr-term .sr-list { list-style: none; max-width: 88ch; margin: 0 auto; padding: 0; }
        #sr-term .sr-list a {
            display: grid;
            grid-template-columns: max-content 1fr;
            column-gap: 2ch;
            padding: 6px 1ch;
            border-left: 1px solid transparent;
        }
        #sr-term .sr-score { grid-row: span 2; color: #6f6f6f; white-space: pre; font-variant-numeric: tabular-nums; }
        #sr-term .sr-title { color: #d6d6d6; overflow-wrap: anywhere; }
        #sr-term .sr-meta { color: #5e5e5e; font-size: 12px; }
        #sr-term .sr-sel a { background: #141414; border-left-color: #8a8a8a; }
        #sr-term .sr-sel .sr-title { color: #ffffff; }
        #sr-term a:visited .sr-title { color: #8c8c8c; }
        #sr-term .sr-end { max-width: 88ch; margin: 18px auto 0; color: #4f4f4f; text-align: center; }
        /* Terminal post page */
        #sr-term .sr-post { max-width: 88ch; margin: 0 auto 22px; padding: 0 1ch 18px; border-bottom: 1px dashed #2a2a2a; }
        #sr-term .sr-post .sr-title { margin: 0 0 4px; font: inherit; font-size: 16px; font-weight: 600; color: #f0f0f0; overflow-wrap: anywhere; }
        #sr-term .sr-post .sr-link { display: inline-block; margin-top: 8px; color: #9a9a9a; text-decoration: underline; text-underline-offset: 3px; }
        #sr-term .sr-text { color: #c4c4c4; overflow-wrap: anywhere; }
        #sr-term .sr-text p, #sr-term .sr-text ul, #sr-term .sr-text ol, #sr-term .sr-text pre, #sr-term .sr-text blockquote, #sr-term .sr-text table { margin: .5em 0; }
        #sr-term .sr-text a { color: #e0e0e0; text-decoration: underline; text-decoration-color: #555; text-underline-offset: 3px; }
        #sr-term .sr-text blockquote { margin-left: 0; padding-left: 1.5ch; border-left: 1px solid #3a3a3a; color: #9a9a9a; }
        #sr-term .sr-text ul, #sr-term .sr-text ol { padding-left: 3ch; }
        #sr-term .sr-text code, #sr-term .sr-text pre { font: inherit; color: #e6e6e6; }
        #sr-term .sr-text pre { white-space: pre-wrap; padding-left: 1.5ch; border-left: 1px solid #2a2a2a; }
        #sr-term .sr-text.sr-md p, #sr-term .sr-text.sr-md blockquote { white-space: pre-line; }
        #sr-term .sr-load { all: unset; cursor: pointer; color: #7a7a7a; font-size: 12px; }
        #sr-term .sr-load:hover, #sr-term .sr-load:focus-visible { color: #e6e6e6; }
        #sr-term .sr-text h1, #sr-term .sr-text h2, #sr-term .sr-text h3, #sr-term .sr-text h4 { font: inherit; font-weight: 600; color: #e6e6e6; margin: .8em 0 .3em; }
        #sr-term .sr-text table { border-collapse: collapse; }
        #sr-term .sr-text td, #sr-term .sr-text th { padding: 0 1ch; border: 1px solid #2a2a2a; }
        #sr-term .sr-thread { max-width: 88ch; margin: 0 auto; }
        #sr-term .sr-c, #sr-term .sr-more {
            margin-left: calc(var(--depth, 0) * 2.5ch);
            padding: 6px 1ch 6px 1.5ch;
            border-left: 1px solid #262626;
        }
        #sr-term .sr-c[data-depth="0"] { border-left-color: #333; margin-top: 10px; }
        #sr-term .sr-c .sr-meta { cursor: pointer; user-select: none; }
        #sr-term .sr-c .sr-meta:hover { color: #9a9a9a; }
        #sr-term .sr-fold::before { content: "[-] "; }
        #sr-term .sr-folded .sr-fold::before { content: "[+] "; }
        #sr-term .sr-folded > .sr-text { display: none; }
        #sr-term .sr-c.sr-sel { border-left-color: #8a8a8a; background: #121212; }
        #sr-term .sr-more a { color: #5e5e5e; font-size: 12px; }
        #sr-term .sr-more a:hover { color: #9a9a9a; }
        #sr-term [hidden] { display: none !important; }
        #sr-term { overflow-anchor: none; }
        #sr-term a.sr-media { cursor: zoom-in; }
        #sr-term a.sr-media.sr-open { cursor: zoom-out; color: #f0f0f0; }
        #sr-term .sr-media-box { display: block; margin: 10px 0 14px; white-space: normal; }
        #sr-term .sr-media-box figure { margin: 0 0 12px; }
        #sr-term .sr-media-box figcaption { margin-bottom: 4px; }
        #sr-term .sr-media-box img, #sr-term .sr-media-box video {
            display: block; max-width: 100%; max-height: 82vh; width: auto; height: auto; background: #000;
        }
        #sr-term .sr-media-box video { min-width: min(320px, 100%); }
        /* "open on Reddit": Reddit's own page back, and a way back to plain */
        html.sr-show-reddit #sr-term { display: none; }
        html.sr-show-reddit body { visibility: visible !important; opacity: 1 !important; pointer-events: auto !important; }
        #sr-plain { display: none; }
        html.sr-show-reddit #sr-plain {
            display: block;
            position: fixed;
            right: 14px;
            bottom: 14px;
            z-index: 2147483000;
            padding: 6px 10px;
            border: 1px solid #333;
            border-radius: 0;
            background: #0b0b0b;
            color: #c9c9c9;
            font: 13px ui-monospace, "SF Mono", Menlo, monospace;
            cursor: pointer;
        }
        #sr-failed {
            position: fixed;
            right: 14px;
            bottom: 14px;
            z-index: 2147483000;
            padding: 6px 10px;
            border: 1px solid #333;
            background: #0b0b0b;
            color: #9a9a9a;
            font: 12px ui-monospace, "SF Mono", Menlo, monospace;
            pointer-events: none;
        }
        @keyframes sr-blink { 50% { opacity: 0; } }
        @media (max-width: 600px) {
            #sr-term { font-size: 13px; padding-left: 12px; padding-right: 12px; }
            #sr-term .sr-head { gap: 1.5ch; }
            #sr-term .sr-list a { column-gap: 1.2ch; padding-left: .5ch; padding-right: .5ch; }
            #sr-term .sr-c, #sr-term .sr-more { margin-left: calc(var(--depth, 0) * 1.2ch); padding-left: 1ch; }
        }

        #shreddit-media-lightbox {
            z-index: 11;
        }

        :root:has(.home-revamp-large), :root:has(.home-revamp-large).theme-dark {
            background-color: var(--color-neutral-background-weak-hover);
        }

        #pdp-credit-bar {
            margin-top: 12px;
        }

        /* Feed cap: hide the infinite-scroll loader so it stops fetching more */
        body.feed-capped shreddit-feed faceplate-partial {
            display: none !important;
        }

        .feed-end-note {
            text-align: center;
            padding: 40px 20px;
            opacity: 0.6;
            font-size: 1rem;
        }

        /* Time's up overlay */
        #time-up {
            position: fixed;
            inset: 0;
            z-index: 2147483600;  /* above the terminal list */
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 32px;
            padding: 24px max(28px, 6vw);
            box-sizing: border-box;
            text-align: center;
            color: #fff;
            background-color: #0e1113e6;
            -webkit-backdrop-filter: blur(20px);
            backdrop-filter: blur(20px);
        }

        #time-up.finished {
            background-color: #0e1113;
        }

        #time-up.finished p {
            opacity: 0.7;
        }

        #time-up p {
            margin: 0;
            max-width: 480px;
            font-size: clamp(1.5rem, 6vw, 2rem);
            line-height: 1.3;
            text-wrap: balance;
        }

        #time-up .time-up-buttons {
            display: flex;
            flex-direction: column;
            align-items: stretch;
            gap: 8px;
            width: min(320px, 100%);
        }

        /* Reset Reddit's own button styles so the text sits centered */
        #time-up button {
            all: unset;
            box-sizing: border-box;
            display: flex;
            align-items: center;
            justify-content: center;
            height: 52px;
            padding: 0 28px;
            border-radius: 50px;
            font-family: inherit;
            font-size: 1.1rem;
            line-height: 1;
            text-align: center;
            cursor: pointer;
            -webkit-tap-highlight-color: transparent;
        }

        #time-up .done {
            background: #ff4500;
            color: #fff;
            font-weight: 600;
            box-shadow: 0 6px 20px #ff450040;
        }

        #time-up .done:active {
            background: #ff5a1f;
        }

        #time-up .snooze {
            color: #ffffff99;
            font-size: 1rem;
        }

        #time-up .snooze:active {
            color: #fff;
        }

        /* Clutter to hide. Sort dropdown intentionally NOT hidden. */
        #left-sidebar, header, #left-sidebar-container, #right-sidebar-container, .promotedlink,
        div[slot="overflow-menu-bar"], .shreddit-subreddit-icon__icon,
        community-status-tooltip, faceplate-hovercard div, div[slot="thumbnail"], div[slot="post-flair"],
        comment-body-header, award-button, author-flair-event-handler, .created-separator, community-highlight-carousel,
        .community-banner, .avatar, .masthead + .shreddit-subreddit-icon__icon, shreddit-subreddit-header-buttons,
        #low-comments-banner {
            display: none !important;
        }

        @media (max-width: 480px) {
            #pdp-credit-bar {
                margin-top: -10px;
            }

            .pt-\\[var\\(--page-y-padding\\)\\] {
                padding-top: 0;
            }
        }
    `;
    // Usually the page's root element exists when the script starts; on the odd injection where it
    // doesn't yet, wait the moment until it does.
    function whenRoot(fn) {
        if (document.documentElement) return fn();
        new MutationObserver((_, observer) => {
            if (!document.documentElement) return;
            observer.disconnect();
            fn();
        }).observe(document, { childList: true });
    }

    whenRoot(() => document.documentElement.appendChild(style));

    // Which plain view this page gets, if any: a subreddit's feed or a post
    function plainPage() {
        const sub = feedSubreddit();
        const sortMatch = window.location.pathname.match(/^\/r\/[^/]+\/(new|top|hot|rising|controversial)\b/);
        const onFeed = Boolean(sub) && !/\/search\b/.test(window.location.pathname);
        const onPost = /^\/(r\/[^/]+\/)?comments\/[^/]+/.test(window.location.pathname);
        const sort = sortMatch ? sortMatch[1] : "hot";
        const page = onFeed ? `feed:${sub}/${sort}` : onPost ? `post:${window.location.pathname}` : null;
        return { sub, sort, onFeed, onPost, page };
    }

    // On a page that gets the plain view, Reddit's page is hidden from the first moment, before anything of
    // it is drawn, so it doesn't flash up while the plain view is being built. If the plain view hasn't
    // appeared within a few seconds (something changed on Reddit's side), Reddit's page comes back rather
    // than leaving a blank screen.
    whenRoot(() => {
        if (!plainPage().page) return;
        document.documentElement.classList.add("sr-terminal");
        setTimeout(() => {
            if (!document.getElementById("sr-term")) document.documentElement.classList.remove("sr-terminal");
        }, 5000);
    });

    // =====================================================================
    // HOMEPAGE BLOCK
    // =====================================================================
    function applyBlockState() {
        const body = document.body;
        if (!body) return;

        // Reddit switches pages without reloading, so check again on every change
        if (!isAllowedPage()) window.location.replace(homeFor());
        else if (hotAddress()) window.location.replace(hotAddress());
    }

    // =====================================================================
    // POST ACTION ROW: votes, comment counts and share live inside each
    // post's shadow DOM, which page CSS can't reach, so add a style there
    // =====================================================================
    const POST_SHADOW_CSS = `
        .shreddit-post-container,
        [data-post-click-location="vote"],
        [data-post-click-location="comments-button"],
        shreddit-post-share-button,
        award-button,
        faceplate-number,
        shreddit-post-overflow-menu {
            display: none !important;
        }
    `;

    function quietPostActions() {
        document.querySelectorAll("shreddit-post").forEach((post) => {
            const root = post.shadowRoot;
            if (!root || root.getElementById("sr-quiet")) return;
            const s = document.createElement("style");
            s.id = "sr-quiet";
            s.textContent = POST_SHADOW_CSS;
            root.append(s);
        });
    }

    // =====================================================================
    // RELATED COMMUNITIES: find the "Related communities" heading and hide
    // its whole section (matched by text since the markup changes)
    // =====================================================================
    function hideRelatedCommunities() {
        document
            .querySelectorAll("h2:not(.sr-checked), h3:not(.sr-checked), h4:not(.sr-checked), [slot='title']:not(.sr-checked)")
            .forEach((heading) => {
                heading.classList.add("sr-checked");
                if (!/^related communities$/i.test(heading.textContent.trim())) return;
                const section =
                    heading.closest("aside, section, faceplate-partial, faceplate-expandable-section-helper") ||
                    heading.parentElement;
                if (section) section.classList.add("simple-reddit-hidden-tabs");
            });
    }

    // =====================================================================
    // FEED / ABOUT TABS: find the tab bar whose tabs are exactly
    // "Feed" and "About" and hide it (Reddit's markup changes, so match by text)
    // =====================================================================
    function hideFeedAboutTabs() {
        const candidates = document.querySelectorAll(
            '[role="tablist"]:not(.simple-reddit-hidden-tabs), faceplate-tabgroup:not(.simple-reddit-hidden-tabs)'
        );
        candidates.forEach((el) => {
            const labels = Array.from(el.querySelectorAll('[role="tab"], a, button'))
                .map((t) => t.textContent.trim().toLowerCase())
                .filter(Boolean);
            if (labels.includes("feed") && labels.includes("about")) {
                el.classList.add("simple-reddit-hidden-tabs");
            }
        });
    }

    // =====================================================================
    // FEED CAP: a feed that ends is much easier to put down
    // =====================================================================
    function capFeed() {
        const body = document.body;
        if (!body || !CONFIG.maxPostsPerFeed) return;

        const posts = document.querySelectorAll("shreddit-feed shreddit-post");
        const capped = posts.length >= CONFIG.maxPostsPerFeed;
        body.classList.toggle("feed-capped", capped);
        if (!capped) return;

        posts.forEach((post, i) => {
            if (i >= CONFIG.maxPostsPerFeed) {
                (post.closest("article") || post).style.display = "none";
            }
        });

        const feed = posts[0].closest("shreddit-feed");
        if (feed && !feed.querySelector(".feed-end-note")) {
            const last = posts[CONFIG.maxPostsPerFeed - 1];
            const note = document.createElement("div");
            note.className = "feed-end-note";
            note.textContent = `That's ${CONFIG.maxPostsPerFeed} posts. You've reached the end.`;
            (last.closest("article") || last).after(note);
        }
    }

    // =====================================================================
    // USAGE: add up time actually on Reddit into today's total. Ticks every 15s;
    // a gap longer than 90s (tab hidden, computer asleep) isn't counted, and
    // neither is time with the tab left open and untouched: after idleMinutes
    // without scrolling, clicking, typing or touching (and no video playing),
    // the count stops until you're back.
    // =====================================================================
    let lastUsageTick = null;
    let lastActivity = Date.now();

    const markActive = () => { lastActivity = Date.now(); };
    for (const type of ["scroll", "wheel", "mousemove", "pointerdown", "keydown", "touchstart"]) {
        window.addEventListener(type, markActive, { capture: true, passive: true });
    }

    function videoPlaying() {
        return [...document.querySelectorAll("video")].some((v) => !v.paused && !v.ended);
    }

    // A playing video counts as being there, so pausing one gets the same grace as stopping scrolling
    function isIdle(now) {
        if (videoPlaying()) lastActivity = now;
        return now - lastActivity > CONFIG.idleMinutes * 60000;
    }

    function trackUsage() {
        if (document.visibilityState !== "visible" || isIdle(Date.now())) {
            lastUsageTick = null;
            return;
        }
        const now = Date.now();
        const usage = GM_getValue(USAGE_KEY, {});
        const today = dayKey();
        if (!(today in usage)) usage[today] = 0; // a visit shows on the calendar even if it was brief
        if (lastUsageTick && now - lastUsageTick < 90000) usage[today] += now - lastUsageTick;
        lastUsageTick = now;

        const oldest = dayKey(new Date(now - CONFIG.keepUsageDays * 86400000));
        for (const key of Object.keys(usage)) if (key < oldest) delete usage[key];
        GM_setValue(USAGE_KEY, usage);

        // Reached the day's limit while reading a feed: back to the home page, which says it's closed
        if (!isAllowedPage()) window.location.replace(homeFor());
    }

    // =====================================================================
    // SESSION TIMER: counts the same time as the calendar does, time actually
    // on Reddit: a tab in view, and not left idle. Away sessionGapMinutes and
    // the next visit starts a fresh session. "A few more minutes" is a few more
    // minutes of that time, not of the clock.
    // =====================================================================
    function sessionTick() {
        if (!CONFIG.sessionLimitMinutes || document.visibilityState !== "visible") return;

        const now = Date.now();
        const lastSeen = GM_getValue("lastSeen", 0);
        let active = GM_getValue("sessionActive", 0);

        if (now - lastSeen > CONFIG.sessionGapMinutes * 60000) {
            active = 0; // been away long enough, so this is a fresh session
            GM_setValue("snoozeAt", 0);
        }
        if (isIdle(now)) {
            GM_setValue("sessionActive", active);
            return; // left alone: neither the session's time nor "last seen" moves on
        }
        if (now - lastSeen < 90000) active += now - lastSeen;
        GM_setValue("sessionActive", active);
        GM_setValue("lastSeen", now);

        if (active >= CONFIG.sessionLimitMinutes * 60000 && active >= GM_getValue("snoozeAt", 0)) {
            showTimeUp(Math.round(active / 60000));
        }
    }

    function showTimeUp(minutes) {
        if (document.getElementById("time-up")) return;

        const overlay = document.createElement("div");
        overlay.id = "time-up";

        const msg = document.createElement("p");
        msg.textContent = `You've been on Reddit for ${minutes} minutes.`;

        const buttons = document.createElement("div");
        buttons.className = "time-up-buttons";

        const done = document.createElement("button");
        done.className = "done";
        done.textContent = "I'm done";
        // Stay on a calm dark screen instead of a blinding about:blank
        done.addEventListener("click", () => {
            document.querySelectorAll("video, audio").forEach((m) => m.pause());
            overlay.classList.add("finished");
            msg.textContent = "Good call. You can close this tab.";
            buttons.remove();
        });

        const snooze = document.createElement("button");
        snooze.className = "snooze";
        snooze.textContent = `${CONFIG.snoozeMinutes} more minutes`;
        snooze.addEventListener("click", () => {
            GM_setValue("snoozeAt", GM_getValue("sessionActive", 0) + CONFIG.snoozeMinutes * 60000);
            overlay.remove();
        });

        buttons.append(done, snooze);
        overlay.append(msg, buttons);
        document.documentElement.append(overlay);
    }

    // =====================================================================
    // TERMINAL FEED: a subreddit's feed drawn as plain monospace lines, in
    // grays, over Reddit's own page: score, title, and a dim line of who,
    // when and how many comments. No images, no buttons. Reddit's page stays
    // underneath, out of sight, and is scrolled behind the scenes so it keeps
    // loading posts up to the feed cap. j/k move, Enter opens.
    // (Self-contained between the TERMINAL FEED markers, so it can be tried
    // on a saved copy of a subreddit page.)
    // TERMINAL FEED START
    function srShort(n) {
        const v = Number(n) || 0;
        return v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v);
    }

    function srAgo(stamp) {
        const minutes = Math.max(0, (Date.now() - Date.parse(stamp)) / 60000);
        if (!isFinite(minutes)) return "";
        if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
        if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
        if (minutes < 60 * 24 * 60) return `${Math.round(minutes / 60 / 24)}d`;
        return `${Math.round(minutes / 60 / 24 / 30)}mo`;
    }

    // A comment's or post's text, rebuilt as plain elements: paragraphs, emphasis, quotes, lists, code and
    // links kept; pictures and video become a [image] / [video] link; Reddit's attributes and widgets dropped.
    function srPlainText(source) {
        const out = document.createElement("div");
        out.className = "sr-text";
        if (!source) return out;
        const KEEP = new Set(["P", "A", "EM", "I", "STRONG", "B", "BLOCKQUOTE", "UL", "OL", "LI", "CODE", "PRE",
                              "BR", "SUP", "SUB", "DEL", "S", "H1", "H2", "H3", "H4", "H5", "H6", "HR", "TABLE",
                              "THEAD", "TBODY", "TR", "TH", "TD", "SPAN", "DIV"]);
        const walk = (from, to) => {
            for (const node of from.childNodes) {
                if (node.nodeType === Node.TEXT_NODE) { to.append(node.textContent); continue; }
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                const tag = node.tagName;
                if (tag === "IMG" || tag === "FIGURE" || tag === "VIDEO" || tag === "SHREDDIT-PLAYER" || tag === "SHREDDIT-PLAYER-2") {
                    const isVideo = tag === "VIDEO" || tag.startsWith("SHREDDIT-PLAYER");
                    const own = node.src || node.querySelector?.("img, source")?.src || node.getAttribute?.("src") || "";
                    const media = node.closest("a")?.href || own;
                    if (to.closest?.("a") || !media) { to.append(isVideo ? "[video]" : "[image]"); continue; }
                    const a = document.createElement("a");
                    a.href = media;
                    a.textContent = isVideo ? "[video]" : "[image]";
                    // The picture itself, when the link around it goes somewhere that isn't one
                    if (own && !srMediaFromUrl(media)) srMarkMedia(a, [{ kind: isVideo ? "video" : "image", src: own }]);
                    to.append(a);
                    continue;
                }
                if (["SCRIPT", "STYLE", "BUTTON", "SVG", "TEMPLATE", "FACEPLATE-TRACKER"].includes(tag) && !node.textContent.trim()) continue;
                if (["SCRIPT", "STYLE", "TEMPLATE", "SVG"].includes(tag)) continue;
                if (!KEEP.has(tag)) { walk(node, to); continue; }
                const el = document.createElement(tag === "DIV" || tag === "SPAN" ? (tag === "DIV" ? "div" : "span") : tag.toLowerCase());
                if (tag === "A" && node.getAttribute("href")) el.href = node.href;
                walk(node, el);
                to.append(el);
            }
        };
        walk(source, out);
        srMarkMediaLinks(out);
        return out;
    }

    // --- Pictures and video, opened in place: a link to one ([image], [video], a picture's address in a
    //     comment) shows it right under the link when clicked, and hides it on a second click. A media item is
    //     { kind: "image" | "video", src, hls?, audio?, loop?, caption? }. ---
    function srMediaFromUrl(url) {
        let u;
        try { u = new URL(url, window.location.href); } catch { return null; }
        if (/^(www\.)?reddit\.com$/.test(u.hostname) && u.pathname === "/media" && u.searchParams.get("url")) {
            return srMediaFromUrl(u.searchParams.get("url"));
        }
        const path = u.pathname.toLowerCase();
        if (u.hostname === "i.imgur.com" && /\.gifv$/.test(path)) {
            return { kind: "video", src: `https://i.imgur.com${u.pathname.replace(/\.gifv$/i, ".mp4")}`, loop: true };
        }
        if (/\.(mp4|webm|mov)$/.test(path)) return { kind: "video", src: u.href, loop: /imgur|giphy|redgifs/.test(u.hostname) };
        if (u.hostname === "v.redd.it") {
            const id = u.pathname.split("/")[1];
            return id ? { kind: "video", hls: `https://v.redd.it/${id}/HLSPlaylist.m3u8`, src: "" } : null;
        }
        if (/^(i|preview|external-preview)\.redd\.it$/.test(u.hostname) || /\.(jpe?g|png|gif|webp|avif)$/.test(path)) {
            return u.hostname === "preview.redd.it" && /\.gif$/.test(path) && u.searchParams.get("format") === "mp4"
                ? { kind: "video", src: u.href, loop: true } : { kind: "image", src: u.href };
        }
        if (u.hostname === "i.imgur.com" && /^\/\w+$/.test(u.pathname)) return { kind: "image", src: `${u.href}.jpg` };
        return null;
    }

    // A post's pictures or video, from Reddit's data for it: a gallery's pictures in order, a Reddit video
    // (with its sound where the browser can play the stream), a gif Reddit turned into video, or the
    // picture the post links to.
    function srPostMedia(post) {
        const d = post?.crosspost_parent_list?.[0] || post;
        if (!d) return [];
        const items = [];
        if (d.is_gallery && Array.isArray(d.gallery_data?.items)) {
            for (const it of d.gallery_data.items) {
                const m = d.media_metadata?.[it.media_id];
                if (!m || m.status !== "valid" || !m.s) continue;
                if (m.e === "AnimatedImage") items.push(m.s.mp4 ? { kind: "video", src: m.s.mp4, loop: true } : { kind: "image", src: m.s.gif });
                else if (m.s.u) items.push({ kind: "image", src: m.s.u });
                if (items.length && it.caption) items[items.length - 1].caption = it.caption;
            }
            if (items.length) return items;
        }
        const rv = d.secure_media?.reddit_video || d.media?.reddit_video;
        if (rv?.fallback_url || rv?.hls_url) {
            const base = (rv.fallback_url || "").replace(/\/DASH_[^/]*$/, "");
            return [{ kind: "video", src: rv.fallback_url, hls: rv.hls_url, loop: !!rv.is_gif,
                      audio: rv.has_audio === false || rv.is_gif || !base ? null : base }];
        }
        const preview = d.preview?.reddit_video_preview;
        if (preview?.fallback_url) return [{ kind: "video", src: preview.fallback_url, hls: preview.hls_url, loop: true }];
        const fromUrl = srMediaFromUrl(d.url_overridden_by_dest || d.url || "");
        if (fromUrl && !(fromUrl.kind === "video" && !fromUrl.src && !fromUrl.hls)) return [fromUrl];
        if (d.post_hint === "image" && d.preview?.images?.[0]?.source?.url) return [{ kind: "image", src: d.preview.images[0].source.url }];
        return [];
    }

    function srCanPlayHls() {
        if (srCanPlayHls.answer === undefined) srCanPlayHls.answer = !!document.createElement("video").canPlayType("application/vnd.apple.mpegurl");
        return srCanPlayHls.answer;
    }

    function srMarkMedia(a, items) {
        const usable = (items || []).filter((m) => m && (m.kind === "image" ? m.src : m.src || (m.hls && srCanPlayHls())));
        if (!usable.length) return;
        a.classList.add("sr-media");
        a.srMedia = usable;
    }

    function srMarkMediaLinks(root) {
        for (const a of root.querySelectorAll("a[href]")) {
            if (a.srMedia) continue;
            const m = srMediaFromUrl(a.getAttribute("href"));
            if (m) srMarkMedia(a, [m]);
        }
    }

    function srMediaBox(items) {
        const box = document.createElement("div");
        box.className = "sr-media-box";
        items.forEach((m, i) => {
            const figure = document.createElement("figure");
            if (items.length > 1) {
                const n = document.createElement("figcaption");
                n.className = "sr-meta";
                n.textContent = `[${i + 1}/${items.length}]${m.caption ? ` ${m.caption}` : ""}`;
                figure.append(n);
            } else if (m.caption) {
                const n = document.createElement("figcaption");
                n.className = "sr-meta";
                n.textContent = m.caption;
                figure.append(n);
            }
            if (m.kind === "image") {
                const img = document.createElement("img");
                img.src = m.src;
                img.alt = "";
                img.loading = i ? "lazy" : "eager";
                img.referrerPolicy = "no-referrer";
                img.addEventListener("error", () => { figure.replaceChildren(srMediaFailed(m.src)); }, { once: true });
                figure.append(img);
            } else {
                const video = document.createElement("video");
                video.controls = true;
                video.playsInline = true;
                video.preload = "metadata";
                video.loop = !!m.loop;
                video.muted = !!m.loop;
                video.src = m.hls && srCanPlayHls() ? m.hls : m.src;
                if (!(m.hls && srCanPlayHls()) && m.audio) srPairAudio(video, m.audio);
                video.addEventListener("error", () => {
                    // The stream wouldn't play: the plain file, without sound, if there is one
                    if (video.src !== m.src && m.src) { video.src = m.src; video.play().catch(() => {}); return; }
                    figure.replaceChildren(srMediaFailed(m.src || m.hls));
                });
                figure.append(video);
                if (i === 0) video.play().catch(() => {});
            }
            box.append(figure);
        });
        return box;
    }

    function srMediaFailed(src) {
        const a = document.createElement("a");
        a.className = "sr-meta";
        a.href = src;
        a.textContent = "[couldn't show this here; open it on its own]";
        return a;
    }

    // Reddit's video files have no sound; the sound is a file of its own, played alongside in step
    function srPairAudio(video, base) {
        const audio = document.createElement("audio");
        const tries = [`${base}/DASH_AUDIO_128.mp4`, `${base}/DASH_AUDIO_64.mp4`, `${base}/DASH_audio.mp4`, `${base}/audio`];
        let at = 0;
        audio.preload = "auto";
        audio.src = tries[at];
        audio.addEventListener("error", () => { if (++at < tries.length) audio.src = tries[at]; });
        const sync = () => { if (Math.abs(audio.currentTime - video.currentTime) > 0.3) audio.currentTime = video.currentTime; };
        video.addEventListener("play", () => { sync(); audio.play().catch(() => {}); });
        video.addEventListener("pause", () => audio.pause());
        video.addEventListener("waiting", () => audio.pause());
        video.addEventListener("playing", () => { sync(); audio.play().catch(() => {}); });
        video.addEventListener("seeked", sync);
        video.addEventListener("volumechange", () => { audio.volume = video.volume; audio.muted = video.muted; });
        video.addEventListener("ratechange", () => { audio.playbackRate = video.playbackRate; });
        video.addEventListener("emptied", () => audio.pause());
    }

    function srToggleMedia(link) {
        if (link.srBox?.isConnected) {
            link.srBox.querySelectorAll("video, audio").forEach((v) => v.pause());
            link.srBox.remove();
            link.srBox = null;
            link.classList.remove("sr-open");
            return;
        }
        const box = srMediaBox(link.srMedia || []);
        link.after(box);
        link.srBox = box;
        link.classList.add("sr-open");
    }

    // --- The whole comment thread, from Reddit's own JSON for the post. Reddit's page only ever renders part
    //     of a thread and hides the rest behind "more replies"; the JSON has most of it, and every gap it leaves
    //     is filled in behind the scenes until the thread is whole: "more replies" from Reddit's morechildren
    //     endpoint, a thread too deep to come in one go ("continue this thread") from that comment's own JSON.
    //     Rows are flat, in thread order: { kind: "c", id, author, score, created, body, media, depth, parent }
    //     for a comment, { kind: "more", parent, depth, ids, count } for replies not loaded yet. ---
    function srPostId() {
        return window.location.pathname.match(/\/comments\/([a-z0-9]+)/i)?.[1]?.toLowerCase() || null;
    }

    function srCommentRow(d, depth) {
        return { kind: "c", id: d.name, author: d.author, score: d.score, created: d.created_utc, body: d.body || "",
                 media: d.media_metadata || null, depth, parent: d.parent_id };
    }

    function srMoreRow(d, depth, ids) {
        return { kind: "more", parent: d.parent_id, depth, ids: ids || [...(d.children || [])], count: d.count || 0 };
    }

    function srIsGap(d) {
        return !!(d.count || (d.children || []).length || d.id === "_");
    }

    function srFlatten(children, depth, rows) {
        for (const child of children || []) {
            const d = child.data || {};
            if (child.kind === "t1") {
                rows.push(srCommentRow(d, depth));
                srFlatten(d.replies?.data?.children, depth + 1, rows);
            } else if (child.kind === "more" && srIsGap(d)) {
                rows.push(srMoreRow(d, depth));
            }
        }
        return rows;
    }

    // Reddit's JSON, tried again after a pause when Reddit says to slow down or has a hiccup
    async function srJson(url) {
        for (let attempt = 0; ; attempt++) {
            const res = await fetch(url, { credentials: "include", headers: { Accept: "application/json" } });
            if (res.ok) return res.json();
            if ((res.status === 429 || res.status >= 500) && attempt < 3) {
                await new Promise((done) => setTimeout(done, 2500 * (attempt + 1)));
                continue;
            }
            throw new Error(`reddit ${res.status}`);
        }
    }

    async function srLoadThread(path) {
        const listing = await srJson(`${path.replace(/\/+$/, "")}.json?limit=500&depth=12&raw_json=1`);
        const comments = listing?.[1]?.data?.children;
        if (!Array.isArray(comments)) throw new Error("thread: no comments");
        return { post: listing?.[0]?.data?.children?.[0]?.data || null, rows: srFlatten(comments, 0, []) };
    }

    // Every gap, filled in turn until there are none, with onChange after each. A gap that won't load is
    // marked and passed over; three in a row and it stops, leaving the rest as buttons to try again.
    async function srFillThread(rows, isCurrent, onChange) {
        let failures = 0;
        for (let step = 0; step < 600 && isCurrent(); step++) {
            const gap = rows.find((r) => r.kind === "more" && !r.failed);
            if (!gap) return;
            try {
                if (gap.ids.length) await srLoadMore(gap, rows);
                else await srLoadDeep(gap, rows);
                failures = 0;
            } catch {
                gap.failed = true;
                if (++failures >= 3) {
                    rows.forEach((r) => { if (r.kind === "more") r.failed = true; });
                    return;
                }
            }
            if (isCurrent()) onChange();
        }
    }

    async function srLoadMore(gap, rows) {
        const ids = gap.ids.splice(0, 100);
        let things;
        try {
            const data = await srJson(`/api/morechildren.json?api_type=json&raw_json=1&limit_children=false&link_id=t3_${srPostId()}`
                + `&children=${ids.join(",")}`);
            things = data?.json?.data?.things || [];
        } catch (error) {
            gap.ids.unshift(...ids);
            throw error;
        }
        srPlace(rows, gap, [...(gap.orphans || []), ...things]);
        if (gap.ids.length) gap.count = Math.max(gap.ids.length, gap.count - ids.length);
        else rows.splice(rows.indexOf(gap), 1);
    }

    // Comments that came back flat, each put under its parent: right before the gap when the parent is the
    // gap's, else after the parent's replies so far. One whose parent hasn't come yet waits for the next batch.
    function srPlace(rows, gap, things) {
        const have = new Set(rows.filter((r) => r.kind === "c").map((r) => r.id));
        const asked = new Set(gap.ids);
        let pending = things.filter((t) => (t.kind === "t1" && !have.has(t.data?.name)) || (t.kind === "more" && srIsGap(t.data || {})));
        for (let moved = true; pending.length && moved;) {
            moved = false;
            pending = pending.filter((t) => {
                const d = t.data || {};
                let at, depth;
                if (d.parent_id === gap.parent) {
                    at = rows.indexOf(gap);
                    depth = gap.depth;
                } else {
                    const p = rows.findIndex((r) => r.kind === "c" && r.id === d.parent_id);
                    if (p < 0) return true;
                    depth = rows[p].depth + 1;
                    at = p + 1;
                    while (at < rows.length && rows[at].depth >= depth && rows[at] !== gap) at++;
                }
                moved = true;
                if (t.kind === "t1") {
                    rows.splice(at, 0, srCommentRow(d, depth));
                    have.add(d.name);
                } else {
                    // Replies already asked for in this gap aren't asked for twice
                    const ids = (d.children || []).filter((id) => !asked.has(id) && !have.has(`t1_${id}`));
                    if (ids.length || (d.id === "_" && !(d.children || []).length)) rows.splice(at, 0, srMoreRow(d, depth, ids));
                }
                return false;
            });
        }
        gap.orphans = pending;
    }

    async function srLoadDeep(gap, rows) {
        const parent = (gap.parent || "").replace(/^t1_/, "");
        if (!/^[a-z0-9]+$/i.test(parent) || gap.parent?.startsWith("t3_")) {
            rows.splice(rows.indexOf(gap), 1);
            return;
        }
        const listing = await srJson(`/comments/${srPostId()}/_/${parent}.json?limit=500&depth=12&raw_json=1`);
        const top = listing?.[1]?.data?.children?.[0];
        const have = new Set(rows.filter((r) => r.kind === "c").map((r) => r.id));
        const found = srFlatten(top?.kind === "t1" ? top.data.replies?.data?.children : [], gap.depth, [])
            .filter((r) => r.kind !== "c" || !have.has(r.id));
        rows.splice(rows.indexOf(gap), 1, ...found);
    }

    // Keeps the comment at the top of the window where it is while rows above it come and go
    function srHoldScroll(view, thread) {
        const top = view.getBoundingClientRect().top;
        let anchor = null;
        for (const el of thread.children) {
            if (el.hidden || !el.classList.contains("sr-c")) continue;
            if (el.getBoundingClientRect().bottom > top) { anchor = el; break; }
        }
        if (!anchor || view.scrollTop < 1) return () => {};
        const before = anchor.getBoundingClientRect().top;
        return () => { if (anchor.isConnected) view.scrollTop += anchor.getBoundingClientRect().top - before; };
    }

    // A comment's markdown as plain elements: paragraphs, quotes, code blocks and links; line breaks kept
    // Pictures and gifs put in a comment ("![img](id)") come as ids into the comment's media list; they show
    // as an [image] / [gif] link that opens the picture in place. Emoji-like emotes are left out.
    function srMarkdown(text, meta) {
        const out = document.createElement("div");
        out.className = "sr-text sr-md";
        const embed = (ref, alt) => {
            const parts = ref.split("|");
            const m = meta?.[ref] || meta?.[parts.slice(0, 2).join("|")] || meta?.[parts.slice(0, 3).join("|")];
            if (parts[0] === "emote" || m?.t === "emote" || m?.e === "Emote") return null;
            const a = document.createElement("a");
            const s = m?.s || {};
            const src = s.mp4 || s.gif || s.u || (/^https?:/.test(ref) ? ref : "");
            if (!src) return null;
            a.href = src;
            a.textContent = s.mp4 || s.gif || parts[0] === "giphy" ? "[gif]" : `[${alt && alt !== "img" ? alt : "image"}]`;
            srMarkMedia(a, [s.mp4 ? { kind: "video", src: s.mp4, loop: true } : srMediaFromUrl(src) || { kind: "image", src }]);
            return a;
        };
        const inline = (el, s) => {
            const re = /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)|(https?:\/\/[^\s<>()]+)/g;
            let last = 0, m;
            // Bold, strike and single-star emphasis marks go; a backslash-escaped mark stays, as itself
            const plain = (t) => t
                .replace(/\\([*_~`>#\[\]()\\^|-])/g, (_, c) => `\u0000${c.charCodeAt(0)}\u0001`)
                .replace(/\*\*|__|~~/g, "")
                .replace(/(^|\s)\*(?=\S)|(\S)\*(?=\s|$|[.,!?;:])/g, "$1$2")
                .replace(/\u0000(\d+)\u0001/g, (_, n) => String.fromCharCode(Number(n)));
            while ((m = re.exec(s))) {
                el.append(plain(s.slice(last, m.index)));
                last = re.lastIndex;
                if (m[2]) {
                    const a = embed(m[2], m[1]);
                    if (a) el.append(a);
                    continue;
                }
                const a = document.createElement("a");
                a.href = m[4] || m[5];
                a.textContent = m[3] ? plain(m[3]) : m[5];
                el.append(a);
            }
            el.append(plain(s.slice(last)));
        };
        for (const block of (text || "").replace(/\r/g, "").split(/\n{2,}/)) {
            const lines = block.split("\n");
            if (!block.replace(/&#x200B;|\u200b/g, "").trim()) continue;
            let el;
            if (lines.every((l) => /^\s*>/.test(l))) {
                el = document.createElement("blockquote");
                inline(el, lines.map((l) => l.replace(/^\s*>\s?/, "")).join("\n"));
            } else if (lines.every((l) => /^( {4}|\t)/.test(l) || !l.trim())) {
                el = document.createElement("pre");
                el.textContent = lines.map((l) => l.replace(/^( {4}|\t)/, "")).join("\n");
            } else {
                el = document.createElement("p");
                inline(el, block);
            }
            out.append(el);
        }
        srMarkMediaLinks(out);
        return out;
    }

    // A terminal-style spinner on a line of the view: "fetching r/x/hot ⠋". null stops it.
    function srSpinner(el, label) {
        if (!el) return;
        if (label === null) {
            clearInterval(el.srSpin);
            el.srSpin = null;
            el.dataset.spin = "";
            el.classList.remove("sr-spinning");
            return;
        }
        if (el.dataset.spin === label) return;
        clearInterval(el.srSpin);
        el.dataset.spin = label;
        el.classList.add("sr-spinning");
        const frames = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
        let i = 0;
        const draw = () => { el.textContent = `> ${label} ${frames[i++ % frames.length]}`; };
        draw();
        el.srSpin = setInterval(draw, 80);
    }

    // A feed's posts, the same shape whether they come from Reddit's JSON or off its page
    async function srLoadFeed(sub, sort, cap) {
        const params = new URLSearchParams(window.location.search);
        params.set("limit", String(cap));
        params.set("raw_json", "1");
        const res = await fetch(`/r/${sub}/${sort}.json?${params}`, { credentials: "include", headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`feed ${res.status}`);
        const children = (await res.json())?.data?.children;
        if (!Array.isArray(children)) throw new Error("feed: no posts");
        return children.filter((c) => c.kind === "t3" && !c.data?.promoted).slice(0, cap).map(({ data: d }) => ({
            permalink: d.permalink, title: d.title, score: d.score, author: d.author,
            created: d.created_utc ? new Date(d.created_utc * 1000).toISOString() : "",
            comments: d.num_comments, domain: d.domain,
        }));
    }

    function srPostFromPage(post) {
        const get = (name) => post.getAttribute(name) || "";
        return { permalink: get("permalink"), title: get("post-title"), score: get("score"), author: get("author"),
                 created: get("created-timestamp"), comments: get("comment-count"), domain: get("domain") };
    }

    function terminalFeed({ sub, sort, cap, homeUrl }) {
        const root = document.documentElement;
        if (!root || !document.body) return;
        root.classList.add("sr-terminal");

        let view = document.getElementById("sr-term");
        if (!view) {
            view = document.createElement("div");
            view.id = "sr-term";
            view.dataset.page = `feed:${sub}/${sort || "hot"}`;
            view.dataset.started = String(Date.now());
            view.tabIndex = -1;
            const head = document.createElement("div");
            head.className = "sr-head";
            const prompt = document.createElement("span");
            prompt.className = "sr-prompt";
            prompt.textContent = `> r/${sub}`;
            const sorts = document.createElement("span");
            sorts.className = "sr-sorts";
            for (const [label, path] of [["hot", "hot/"], ["new", "new/"], ["top", "top/"]]) {
                const a = document.createElement("a");
                a.textContent = label;
                a.href = `/r/${sub}/${path}`;
                if ((sort || "hot") === label) a.className = "sr-on";
                sorts.append(a);
            }
            const home = document.createElement("a");
            home.className = "sr-home";
            home.href = homeUrl;
            home.textContent = "~ home";
            head.append(prompt, sorts, home);
            const list = document.createElement("ol");
            list.className = "sr-list";
            const end = document.createElement("div");
            end.className = "sr-end";
            view.append(head, list, end);
            root.append(view);  // outside <body>, so Reddit's own page and its styles leave it alone
            view.addEventListener("keydown", onKey);
            document.addEventListener("keydown", (event) => { if (!event.target.closest?.("input, textarea, [contenteditable]")) onKey(event); });
            view.focus({ preventScroll: true });
        }

        // The feed's posts from Reddit's own data for it (the same JSON its page is built from), so the list
        // doesn't depend on how Reddit's page is laid out. Until it arrives, "loading"; if it can't be had
        // (not logged in, say), the posts read off Reddit's page, as before.
        const feedKey = `${sub}/${sort || "hot"}${window.location.search}`;
        if (terminalFeed.jsonFor !== feedKey) {
            terminalFeed.jsonFor = feedKey;
            terminalFeed.json = "loading";
            srLoadFeed(sub, sort || "hot", cap)
                .then((posts) => { if (terminalFeed.jsonFor === feedKey) { terminalFeed.json = posts; scheduleUpdate(); } })
                .catch(() => { if (terminalFeed.jsonFor === feedKey) { terminalFeed.json = "failed"; scheduleUpdate(); } });
        }
        const list = view.querySelector(".sr-list");
        const end = view.querySelector(".sr-end");
        if (terminalFeed.json === "loading") {
            srSpinner(end, `fetching r/${sub}/${sort || "hot"}`);
            return "working";
        }
        if (Array.isArray(terminalFeed.json)) {
            const posts = terminalFeed.json;
            if (list.dataset.key !== feedKey) {
                list.dataset.key = feedKey;
                showPosts(posts);
            }
            srSpinner(end, null);
            end.textContent = posts.length ? `-- ${posts.length} posts. that's the feed. --` : "-- nothing here --";
            return "working";
        }

        // Fallback: the posts Reddit's page has loaded so far, in order, once each, up to the cap
        const seen = new Set();
        const posts = [];
        for (const post of document.querySelectorAll("shreddit-post[post-title]")) {
            const id = post.getAttribute("id") || post.getAttribute("permalink");
            if (seen.has(id) || post.closest("#sr-term")) continue;
            seen.add(id);
            posts.push(srPostFromPage(post));
            if (posts.length >= cap) break;
        }

        // Nothing to show after a few seconds: Reddit's page has changed in a way this can't read
        if (!posts.length && Date.now() - Number(view.dataset.started) > 5000) {
            srSpinner(end, null);
            return "failed";
        }

        // Keep Reddit's page loading behind the scenes until the cap, by scrolling it to its end. Nothing is
        // shown until it's all there (or the page stops giving more), so the list arrives whole.
        const full = posts.length >= cap;
        if (!full) {
            const now = Date.now();
            terminalFeed.tries = terminalFeed.count === posts.length ? (terminalFeed.tries || 0) : 0;
            terminalFeed.count = posts.length;
            if (now - (terminalFeed.last || 0) > 700 && terminalFeed.tries < 6) {
                terminalFeed.last = now;
                terminalFeed.tries += 1;
                window.scrollTo(0, document.documentElement.scrollHeight);
            }
        }
        const settled = full || terminalFeed.tries >= 6 || Date.now() - Number(view.dataset.started) > 8000;
        if (!settled || !posts.length) {
            srSpinner(end, `fetching r/${sub}/${sort || "hot"}`);
            return posts.length ? "working" : "waiting";
        }
        if (list.dataset.key !== `page:${posts.length}`) {
            list.dataset.key = `page:${posts.length}`;
            showPosts(posts);
        }
        srSpinner(end, null);
        end.textContent = `-- ${posts.length} posts. that's the feed. --`;
        return "working";

        // The whole list at once, printed in quick succession like terminal output
        function showPosts(posts) {
            const scoreWidth = Math.max(3, ...posts.map((p) => srShort(p.score).length));
            const rows = posts.map((post, i) => {
                const li = row(post, scoreWidth);
                li.style.setProperty("--i", i);
                return li;
            });
            list.classList.add("sr-print");
            list.replaceChildren(...rows);
            if (list.firstElementChild) list.firstElementChild.classList.add("sr-sel");
        }

        function row(post, scoreWidth) {
            const li = document.createElement("li");
            const a = document.createElement("a");
            a.href = post.permalink;
            const score = document.createElement("span");
            score.className = "sr-score";
            score.textContent = srShort(post.score).padStart(scoreWidth, " ");
            const title = document.createElement("span");
            title.className = "sr-title";
            title.textContent = post.title;
            const meta = document.createElement("span");
            meta.className = "sr-meta";
            const comments = Number(post.comments) || 0;
            const domain = post.domain;
            meta.textContent = [
                `u/${post.author}`, srAgo(post.created),
                `${comments} comment${comments === 1 ? "" : "s"}`,
                domain && !domain.startsWith("self.") ? domain : "",
            ].filter(Boolean).join(" · ");
            a.append(score, title, meta);
            li.append(a);
            li.addEventListener("mouseenter", () => select(li));
            return li;
        }

        function select(li) {
            if (!li) return;
            view.querySelectorAll(".sr-sel").forEach((x) => x.classList.remove("sr-sel"));
            li.classList.add("sr-sel");
        }

        function onKey(event) {
            if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
            const current = view.querySelector(".sr-sel");
            if (event.key === "j" || event.key === "ArrowDown") {
                const next = current?.nextElementSibling;
                if (next) { select(next); next.scrollIntoView({ block: "nearest" }); }
            } else if (event.key === "k" || event.key === "ArrowUp") {
                const prev = current?.previousElementSibling;
                if (prev) { select(prev); prev.scrollIntoView({ block: "nearest" }); }
            } else if ((event.key === "Enter" || event.key === "o") && current) {
                window.location.href = current.querySelector("a").href;
            } else return;
            event.preventDefault();
        }
    }

    // A post and its comments, as plain text: the title, a dim line, the post's text, then the thread indented
    // by depth with thin guides. Clicking a comment's dim line, or Enter, folds its replies. Replies Reddit
    // hasn't loaded show as a link to that thread on Reddit. The header has the post's subreddit to go back to.
    // The post this address is for. A post's page can hold other posts too (the feed it was opened from,
    // "more posts" below), and the first one on the page isn't always this one, so match the post's id
    // from the address. Until it has loaded, none.
    function thisPagesPost() {
        const id = window.location.pathname.match(/\/comments\/([a-z0-9]+)/i)?.[1]?.toLowerCase();
        const all = [...document.querySelectorAll("shreddit-post[post-title]")];
        if (!id) return all[0] || null;
        return all.find((p) => (p.getAttribute("id") || "").toLowerCase() === `t3_${id}`
            || (p.getAttribute("permalink") || "").toLowerCase().includes(`/comments/${id}/`)) || null;
    }

    function terminalPost({ homeUrl }) {
        const root = document.documentElement;
        if (!root || !document.body) return;
        const post = thisPagesPost();
        root.classList.add("sr-terminal");

        let view = document.getElementById("sr-term");
        if (!view) {
            view = document.createElement("div");
            view.id = "sr-term";
            view.dataset.page = `post:${window.location.pathname}`;
            view.dataset.started = String(Date.now());
            view.tabIndex = -1;
            const sub = (post?.getAttribute("subreddit-prefixed-name") || window.location.pathname.match(/^\/r\/[^/]+/)?.[0]?.slice(1) || "").replace(/^\/?/, "");
            const head = document.createElement("div");
            head.className = "sr-head";
            const prompt = document.createElement("span");
            prompt.className = "sr-prompt";
            prompt.textContent = sub ? `> ${sub} / comments` : "> comments";
            const back = document.createElement("a");
            back.href = sub ? `/${sub}/` : homeUrl;
            back.className = "sr-back";
            back.textContent = sub ? `< ${sub}` : "< back";
            head.append(prompt, back);
            const top = document.createElement("article");
            top.className = "sr-post";
            const thread = document.createElement("div");
            thread.className = "sr-thread";
            const end = document.createElement("div");
            end.className = "sr-end";
            view.append(head, top, thread, end);
            root.append(view);
            view.addEventListener("keydown", onKey);
            document.addEventListener("keydown", (event) => {
                if (!root.classList.contains("sr-show-reddit") && !event.target.closest?.("input, textarea, [contenteditable]")) onKey(event);
            });
            view.focus({ preventScroll: true });
        }

        if (!post) return Date.now() - Number(view.dataset.started) > 5000 ? "failed" : "waiting";

        // The post, once
        const top = view.querySelector(".sr-post");
        if (post && !top.childElementCount) {
            const get = (name) => post.getAttribute(name) || "";
            const title = document.createElement("h1");
            title.className = "sr-title";
            title.textContent = get("post-title");
            const comments = Number(get("comment-count")) || 0;
            const meta = document.createElement("div");
            meta.className = "sr-meta";
            meta.textContent = [`u/${get("author")}`, srAgo(get("created-timestamp")), `${srShort(get("score"))} points`,
                                `${comments} comment${comments === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
            top.append(title, meta);
            const domain = get("domain"), href = get("content-href");
            if (href && domain && !domain.startsWith("self.")) {
                const link = document.createElement("a");
                link.className = "sr-link";
                link.href = href;
                link.textContent = /^(i\.redd\.it|i\.imgur\.com)$/.test(domain) || get("post-type") === "image" ? `[image] ${domain}`
                    : get("post-type") === "video" ? `[video] ${domain}` : `-> ${domain}`;
                const media = srMediaFromUrl(href);
                if (media) srMarkMedia(link, [media]);
                top.append(link);
            }
            const body = post.querySelector('[slot="text-body"] .md, [slot="text-body"]');
            if (body) top.append(srPlainText(body));
            top.dataset.author = get("author");
        }

        // The whole thread, from Reddit's JSON, filled in behind the scenes until every reply is there. Until
        // it arrives, "loading"; if it can't be had, the comments Reddit's own page has loaded.
        const thread = view.querySelector(".sr-thread");
        const end = view.querySelector(".sr-end");
        const path = window.location.pathname;
        if (terminalPost.jsonFor !== path) {
            terminalPost.jsonFor = path;
            terminalPost.json = "loading";
            terminalPost.version = 0;
            terminalPost.cache = new Map();
            terminalPost.filling = false;
            srLoadThread(path)
                .then((loaded) => { if (terminalPost.jsonFor === path) { terminalPost.json = loaded; fill(); scheduleUpdate(); } })
                .catch(() => { if (terminalPost.jsonFor === path) { terminalPost.json = "failed"; scheduleUpdate(); } });
        }
        if (terminalPost.json === "loading") {
            srSpinner(end, "loading comments");
            return "working";
        }
        if (terminalPost.json?.rows) {
            const { rows, post: data } = terminalPost.json;
            // The post's pictures or video, from Reddit's data, behind its [image] / [video] / [gallery] link
            if (data && !top.dataset.media) {
                top.dataset.media = "1";
                const items = srPostMedia(data);
                let link = top.querySelector(":scope > .sr-link");
                if (items.length && !link) {
                    link = document.createElement("a");
                    link.className = "sr-link";
                    link.href = items[0].src || data.url || "#";
                    top.querySelector(":scope > .sr-meta")?.after(link);
                }
                if (items.length) srMarkMedia(link, items);
                if (link?.srMedia) {
                    const domain = data.crosspost_parent_list?.[0]?.domain || data.domain || "";
                    link.textContent = items.length > 1 ? `[gallery · ${items.length}]` : `[${items[0].kind}] ${domain}`;
                }
            }
            const key = `json:${terminalPost.version}:${rows.length}:${terminalPost.filling}`;
            if (thread.dataset.key !== key) {
                thread.dataset.key = key;
                const hold = srHoldScroll(view, thread);
                const op = top.dataset.author;
                // Comments already drawn are kept as they are (folded, selected, a picture open), new ones added
                const cache = terminalPost.cache;
                thread.replaceChildren(...rows.map((r) => {
                    if (r.kind !== "c") return jsonMoreRow(r);
                    if (!cache.has(r.id)) cache.set(r.id, jsonCommentRow(r, op));
                    return cache.get(r.id);
                }));
                refold();
                hold();
            }
            const shown = rows.filter((r) => r.kind === "c").length;
            const waiting = rows.filter((r) => r.kind === "more").reduce((n, r) => n + Math.max(r.count, r.ids.length, 1), 0);
            const many = (n) => `${n} comment${n === 1 ? "" : "s"}`;
            if (terminalPost.filling && waiting) srSpinner(end, `${many(shown)}; loading the rest`);
            else {
                srSpinner(end, null);
                end.textContent = waiting ? `-- ${many(shown)}; some replies wouldn't load, [try again] in the thread --` : `-- ${many(shown)} --`;
            }
            return "working";
        }

        // The comments loaded so far, in thread order, redrawn when more arrive (folds kept)
        // Comments and Reddit's "N more replies" markers together, in page order, which is thread order
        srSpinner(end, null);
        const items = [...document.querySelectorAll("shreddit-comment[thingid], faceplate-partial[src*='more-comments']")]
            .filter((x) => !x.closest("#sr-term"));
        const comments = items.filter((x) => x.matches("shreddit-comment"));
        const partials = items.filter((x) => !x.matches("shreddit-comment"));
        const key = `${comments.length}/${partials.length}`;
        if (thread.dataset.key !== key) {
            thread.dataset.key = key;
            const folded = new Set([...thread.querySelectorAll(".sr-c.sr-folded")].map((c) => c.dataset.id));
            const selected = thread.querySelector(".sr-sel")?.dataset.id;
            const op = top.dataset.author;
            const rows = [];
            for (const item of items) {
                rows.push(item.matches("shreddit-comment") ? commentRow(item, op, folded.has(item.getAttribute("thingid"))) : moreRow(item));
            }
            thread.replaceChildren(...rows);
            if (!rows.length) thread.textContent = "";
            refold();
            const again = selected && thread.querySelector(`.sr-c[data-id="${selected}"]`);
            if (again) again.classList.add("sr-sel");
        }
        const total = Number(post?.getAttribute("comment-count")) || 0;
        view.querySelector(".sr-end").textContent = comments.length >= total || !total
            ? `-- ${comments.length} comment${comments.length === 1 ? "" : "s"} --`
            : `-- ${comments.length} of ${total} comments loaded so far --`;

        // Keep Reddit's page loading comments behind the scenes, as the feed does, for a little while
        if (comments.length < total) {
            const now = Date.now();
            terminalPost.tries = terminalPost.count === comments.length ? (terminalPost.tries || 0) : 0;
            terminalPost.count = comments.length;
            if (now - (terminalPost.last || 0) > 700 && terminalPost.tries < 6) {
                terminalPost.last = now;
                terminalPost.tries += 1;
                window.scrollTo(0, document.documentElement.scrollHeight);
            }
        }
        return "working";

        function commentRow(c, op, isFolded) {
            const get = (name) => c.getAttribute(name) || "";
            const depth = Math.min(Number(get("depth")) || 0, 12);
            const row = document.createElement("section");
            row.className = `sr-c${isFolded ? " sr-folded" : ""}`;
            row.dataset.id = get("thingid");
            row.dataset.depth = String(depth);
            row.style.setProperty("--depth", depth);
            const meta = document.createElement("div");
            meta.className = "sr-meta";
            const author = get("author");
            meta.textContent = [`u/${author}${author && author === op ? " (op)" : ""}`, srAgo(get("created")),
                                `${srShort(get("score"))} points`].join(" · ");
            const fold = document.createElement("span");
            fold.className = "sr-fold";
            meta.prepend(fold);
            meta.addEventListener("click", () => toggle(row));
            const body = c.querySelector(':scope [slot="comment"]');
            row.append(meta, srPlainText(body));
            row.addEventListener("mouseenter", () => select(row));
            return row;
        }

        // Fill in the thread's gaps, one at a time, redrawing as they come
        function fill() {
            const loaded = terminalPost.json;
            if (terminalPost.filling || !loaded?.rows) return;
            terminalPost.filling = true;
            const current = () => terminalPost.json === loaded && terminalPost.jsonFor === window.location.pathname;
            srFillThread(loaded.rows, current, () => { terminalPost.version += 1; scheduleUpdate(); })
                .finally(() => {
                    if (terminalPost.json !== loaded) return;
                    terminalPost.filling = false;
                    terminalPost.version += 1;
                    scheduleUpdate();
                });
        }

        function jsonCommentRow(r, op) {
            const depth = Math.min(r.depth, 12);
            const row = document.createElement("section");
            row.className = "sr-c";
            row.dataset.id = r.id;
            row.dataset.depth = String(depth);
            row.style.setProperty("--depth", depth);
            const meta = document.createElement("div");
            meta.className = "sr-meta";
            const when = r.created ? new Date(r.created * 1000).toISOString() : "";
            meta.textContent = [`u/${r.author}${r.author && r.author === op ? " (op)" : ""}`, srAgo(when),
                                `${srShort(String(r.score ?? ""))} points`].join(" · ");
            const fold = document.createElement("span");
            fold.className = "sr-fold";
            meta.prepend(fold);
            meta.addEventListener("click", () => toggle(row));
            row.append(meta, srMarkdown(r.body, r.media));
            row.addEventListener("mouseenter", () => select(row));
            return row;
        }

        // Replies still on their way: a dim line while the thread fills in; one that wouldn't load is a button
        // to try again here.
        function jsonMoreRow(r) {
            const depth = Math.min(r.depth, 12);
            const row = document.createElement("div");
            row.className = "sr-more";
            row.dataset.depth = String(depth);
            row.style.setProperty("--depth", depth);
            const n = r.ids.length ? Math.max(r.count, r.ids.length) : 0;
            const what = n ? `${n} more ${depth === 0 ? `comment${n === 1 ? "" : "s"}` : `repl${n === 1 ? "y" : "ies"}`}` : "the rest of this thread";
            if (terminalPost.filling && !r.failed) {
                const note = document.createElement("span");
                note.className = "sr-meta";
                note.textContent = `[loading ${what}…]`;
                row.append(note);
                return row;
            }
            const button = document.createElement("button");
            button.type = "button";
            button.className = "sr-load";
            button.textContent = r.failed ? `[couldn't load ${what}; try again]` : `[load ${what}]`;
            button.addEventListener("click", () => {
                terminalPost.json?.rows?.forEach((x) => { if (x.kind === "more") x.failed = false; });
                fill();
                scheduleUpdate();
            });
            row.append(button);
            return row;
        }

        // Replies Reddit's page hasn't loaded: its "more replies" button pressed behind the scenes, once, so
        // they load into the page and show up here; a button here presses it again.
        function moreRow(partial) {
            const owner = partial.parentElement?.closest("shreddit-comment");
            const depth = owner ? Math.min((Number(owner.getAttribute("depth")) || 0) + 1, 12) : 0;
            const row = document.createElement("div");
            row.className = "sr-more";
            row.dataset.depth = String(depth);
            row.style.setProperty("--depth", depth);
            const press = () => partial.querySelector("button")?.click();
            if (!partial.dataset.srPressed) {
                partial.dataset.srPressed = "1";
                setTimeout(press, 0);
            }
            const button = document.createElement("button");
            button.type = "button";
            button.className = "sr-load";
            const count = partial.textContent.match(/(\d[\d,]*)\s+more\s+(repl|comment)/i);
            button.textContent = count ? `[load ${count[1]} more ${count[2].toLowerCase() === "repl" ? "replies" : "comments"}]` : "[load more replies]";
            button.addEventListener("click", () => { button.textContent = "[loading…]"; press(); });
            row.append(button);
            return row;
        }

        // Hide everything under a folded comment: the rows after it that are deeper than it
        function refold() {
            let hideBelow = Infinity;
            for (const row of thread.children) {
                const depth = Number(row.dataset.depth);
                if (depth <= hideBelow) hideBelow = Infinity;
                row.hidden = depth > hideBelow;
                if (!row.hidden && row.classList.contains("sr-folded")) hideBelow = depth;
            }
        }

        function toggle(row) {
            row.classList.toggle("sr-folded");
            refold();
        }

        function select(row) {
            if (!row) return;
            view.querySelectorAll(".sr-sel").forEach((x) => x.classList.remove("sr-sel"));
            row.classList.add("sr-sel");
        }

        function onKey(event) {
            if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
            const rows = [...thread.querySelectorAll(".sr-c")].filter((r) => !r.hidden);
            const current = thread.querySelector(".sr-sel");
            const at = rows.indexOf(current);
            if (event.key === "j" || event.key === "ArrowDown") {
                const next = rows[at + 1] || (at < 0 ? rows[0] : null);
                if (next) { select(next); next.scrollIntoView({ block: "nearest" }); }
            } else if (event.key === "k" || event.key === "ArrowUp") {
                const prev = rows[at - 1];
                if (prev) { select(prev); prev.scrollIntoView({ block: "nearest" }); }
            } else if (event.key === "Enter" && current) {
                toggle(current);
            } else return;
            event.preventDefault();
        }
    }
    // TERMINAL FEED END

    // Clicks on the list's links never reach Reddit, which would open them in place under the list. A plain
    // click is followed here, a full page load; with a modifier key or the middle button, the browser opens
    // the new tab as usual.
    // A link to a picture or video opens it in place instead.
    window.addEventListener("click", (event) => {
        const link = event.target.closest?.("#sr-term a[href]");
        if (!link) return;
        event.stopImmediatePropagation();
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (link.srMedia) { srToggleMedia(link); return; }
        window.location.assign(link.href);
    }, true);
    window.addEventListener("auxclick", (event) => {
        if (event.target.closest?.("#sr-term a[href]")) event.stopImmediatePropagation();
    }, true);

    // =====================================================================
    // WHEN THE PLAIN VIEW CAN'T READ REDDIT'S PAGE: it steps aside for
    // Reddit's own page, with a small note, and the script remembers, so the
    // home page can say the plain view needs fixing. The gate, limits and
    // timers don't depend on Reddit's page and keep working either way.
    // =====================================================================
    const PROBLEM_KEY = "plainViewProblem";
    let plainFailedOn = null;
    let plainCleared = false;

    function plainViewFailed(page, kind) {
        plainFailedOn = page;
        document.getElementById("sr-term")?.remove();
        document.getElementById("sr-plain")?.remove();
        document.documentElement.classList.remove("sr-terminal", "sr-show-reddit");
        const note = document.createElement("div");
        note.id = "sr-failed";
        note.textContent = "[plain view couldn't read this page]";
        document.documentElement.append(note);
        setTimeout(() => note.remove(), 8000);
        const before = GM_getValue(PROBLEM_KEY, null);
        GM_setValue(PROBLEM_KEY, { since: before?.since || new Date().toISOString(), last: new Date().toISOString(), kind });
    }

    function plainViewWorks() {
        if (plainCleared) return;
        plainCleared = true;
        if (GM_getValue(PROBLEM_KEY, null)) GM_setValue(PROBLEM_KEY, null);
    }

    // =====================================================================
    // RUN LOOP: at most once per animation frame
    // =====================================================================
    let scheduled = false;
    function update() {
        scheduled = false;
        applyBlockState();
        capFeed();
        const { sub, sort, onFeed, onPost, page } = plainPage();
        // Reddit can change pages without reloading: off a feed or post, the plain view goes; on another, it's redrawn
        const shown = document.getElementById("sr-term");
        if (shown && shown.dataset.page !== page) {
            shown.remove();
            document.getElementById("sr-plain")?.remove();
            document.documentElement.classList.remove("sr-terminal", "sr-show-reddit");
        }
        if (page && page !== plainFailedOn) {
            const status = onFeed ? terminalFeed({ sub, sort, cap: CONFIG.maxPostsPerFeed || 25, homeUrl: HOME_FROM_REDDIT })
                                  : terminalPost({ homeUrl: HOME_FROM_REDDIT });
            if (status === "working") plainViewWorks();
            else if (status === "failed") plainViewFailed(page, onFeed ? "subreddit" : "post");
        }
        hideFeedAboutTabs();
        hideRelatedCommunities();
        quietPostActions();
    }
    function scheduleUpdate() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(update);
    }

    whenRoot(() => {
        new MutationObserver(scheduleUpdate).observe(document.documentElement, {
            childList: true,
            subtree: true,
        });
        scheduleUpdate();
    });
    window.addEventListener("popstate", scheduleUpdate);
    document.addEventListener("DOMContentLoaded", scheduleUpdate);
    document.addEventListener("visibilitychange", sessionTick);
    setInterval(sessionTick, 30000);
    document.addEventListener("visibilitychange", trackUsage);
    setInterval(trackUsage, 15000);

    scheduleUpdate();
    sessionTick();
    trackUsage();
})();
