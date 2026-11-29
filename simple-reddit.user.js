// ==UserScript==
// @name         Simple Reddit (Philosophical Minimalism with Linked Authors + User Pages)
// @namespace    http://tampermonkey.net/
// @version      5.1
// @updateURL    https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/simple-reddit.user.js
// @downloadURL  https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/simple-reddit.user.js
// @description  Sends Reddit's home/popular/all to reddit.grahamhagenah.com; compact title-only feeds; muted images, capped feeds, session timer; tracks Reddit time for the calendar there
// @match        https://www.reddit.com/*
// @match        https://reddit.grahamhagenah.com/*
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
        homeUrl: "https://reddit.grahamhagenah.com/", // where Reddit's homepage, Popular and All send you
        imageSaturation: 0.2,     // 0 = full grayscale, 1 = normal color
        maxPostsPerFeed: 25,      // stop the feed after this many posts (0 = no limit)
        sessionLimitMinutes: 20,  // show a "time's up" screen after this long (0 = off)
        snoozeMinutes: 5,         // how long "a few more minutes" lasts
        sessionGapMinutes: 30,    // away this long = new session, timer resets
        keepUsageDays: 400,       // how far back the time-per-day record goes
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

    // --- On the home page: hand the record over for the calendar, and nothing else ---
    if (window.location.hostname === new URL(CONFIG.homeUrl).hostname) {
        const handOver = () => {
            if (!document.documentElement) return;
            document.documentElement.dataset.redditUsage = JSON.stringify(GM_getValue(USAGE_KEY, {}));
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
        /^\/search/,                           // search results
        /^\/(user|u)\/[^/]+/,                  // user pages
        /^\/comments\//,                       // short post links, which Reddit forwards to the post
        /^\/(gallery|media)\b/,                // a post's pictures opened on their own
        /^\/(login|register|account|settings|prefs|message|notifications|chat)\b/, // your account
    ];

    // --- Subreddit feeds open only by way of the home page. Typing a subreddit's address, or picking it
    //     from history, lands on the home page with the search bar already filled in, so going in takes
    //     one deliberate Enter. The home page marks the way in with #via-home, which gives this tab a pass
    //     to that subreddit for a while. Posts, search and user pages open directly as before. ---
    const PASS_KEY = "subredditPasses";
    const PASS_MINUTES = 60;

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

    if (window.location.hash === "#via-home" && feedSubreddit()) {
        grantPass(feedSubreddit());
        history.replaceState(null, "", window.location.pathname + window.location.search);
    }

    function isAllowedPage() {
        if (!ALLOWED_PATHS.some((re) => re.test(window.location.pathname))) return false;
        const sub = feedSubreddit();
        return !sub || hasPass(sub);
    }

    // Where a page that isn't allowed goes: the home page, with the subreddit ready in its search bar
    function homeFor() {
        const sub = feedSubreddit();
        return sub ? `${CONFIG.homeUrl}?r=${encodeURIComponent(sub)}` : CONFIG.homeUrl;
    }

    // Leave before anything draws, so the feed never flashes up
    if (!isAllowedPage()) {
        window.location.replace(homeFor());
        return;
    }

    // --- Inject CSS ---
    const style = document.createElement("style");
    style.textContent = `
        body {
            padding-top: 54px;
        }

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

        #custom-reddit-header {
            width: 100%;
            text-align: center;
            padding: 8px 12px;
            position: absolute; /* scrolls away with the page instead of sticking */
            top: 0;
            left: 0;
            z-index: 10;
            background: transparent;
            box-sizing: border-box;
        }

        #shreddit-media-lightbox {
            z-index: 11;
        }

        :root:has(.home-revamp-large), :root:has(.home-revamp-large).theme-dark {
            background-color: var(--color-neutral-background-weak-hover);
        }

        #custom-reddit-header form {
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 8px;
            margin: 0;
        }

        #custom-reddit-header input[type="text"] {
            box-sizing: border-box;
            height: 38px;
            padding: 0 18px;
            font-size: 16px; /* 16px+ keeps iPhone from zooming in on tap */
            border: 1px solid #ffffff14;
            border-radius: 50px;
            width: min(460px, 100%);
            background-color: #ffffff08;
            color: white;
            margin: 0;
            transition: background-color 0.15s, border-color 0.15s;
        }

        #custom-reddit-header input[type="text"]::placeholder {
            color: #ffffff4d;
        }

        #custom-reddit-header input[type="text"]:focus {
            outline: none;
            background-color: #ffffff12;
            border-color: #ffffff40;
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
            z-index: 100;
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
            #custom-reddit-header input[type="text"] {
                width: 100%;
            }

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

    // =====================================================================
    // HOMEPAGE BLOCK
    // =====================================================================
    function applyBlockState() {
        const body = document.body;
        if (!body) return;

        // Reddit switches pages without reloading, so check again on every change
        if (!isAllowedPage()) window.location.replace(homeFor());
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
    // USAGE: add up visible time on Reddit into today's total. Ticks every 15s;
    // a gap longer than 90s (tab hidden, computer asleep) isn't counted.
    // =====================================================================
    let lastUsageTick = null;

    function trackUsage() {
        if (document.visibilityState !== "visible") {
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
    }

    // =====================================================================
    // SESSION TIMER: only counts time while a Reddit tab is visible
    // =====================================================================
    function sessionTick() {
        if (!CONFIG.sessionLimitMinutes || document.visibilityState !== "visible") return;

        const now = Date.now();
        const lastSeen = GM_getValue("lastSeen", 0);
        let start = GM_getValue("sessionStart", now);

        if (now - lastSeen > CONFIG.sessionGapMinutes * 60000) {
            start = now; // been away long enough, so this is a fresh session
            GM_setValue("snoozeUntil", 0);
        }
        GM_setValue("sessionStart", start);
        GM_setValue("lastSeen", now);

        const elapsedMin = (now - start) / 60000;
        if (elapsedMin >= CONFIG.sessionLimitMinutes && now > GM_getValue("snoozeUntil", 0)) {
            showTimeUp(Math.round(elapsedMin));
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
            GM_setValue("snoozeUntil", Date.now() + CONFIG.snoozeMinutes * 60000);
            overlay.remove();
        });

        buttons.append(done, snooze);
        overlay.append(msg, buttons);
        document.documentElement.append(overlay);
    }

    // =====================================================================
    // HEADER SEARCH BAR (outside <body> so the block CSS never hides it)
    // =====================================================================
    function addHeaderForm() {
        if (document.getElementById("custom-reddit-header")) return;

        const header = document.createElement("div");
        header.id = "custom-reddit-header";

        const form = document.createElement("form");
        form.action = "https://www.reddit.com/search/";
        form.method = "GET";
        form.autocomplete = "off";

        const input = document.createElement("input");
        input.type = "text";
        input.name = "q";
        input.placeholder = "Search or r/subreddit";

        input.addEventListener("keydown", (e) => {
            if (e.key !== "Enter") return;
            const m = input.value.trim().match(/^\/?(r|u)\/([A-Za-z0-9_-]+)\/?$/i);
            if (m) {
                e.preventDefault();
                const prefix = m[1].toLowerCase() === "u" ? "user" : "r";
                if (prefix === "r") grantPass(m[2].toLowerCase()); // typed it here, so it's deliberate
                window.location.href = `https://www.reddit.com/${prefix}/${m[2]}/`;
            }
        });

        form.appendChild(input);
        header.appendChild(form);
        document.documentElement.prepend(header);
    }

    // =====================================================================
    // RUN LOOP: at most once per animation frame
    // =====================================================================
    let scheduled = false;
    function update() {
        scheduled = false;
        addHeaderForm();
        applyBlockState();
        capFeed();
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
