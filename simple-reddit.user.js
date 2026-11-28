// ==UserScript==
// @name         Simple Reddit (Philosophical Minimalism with Linked Authors + User Pages)
// @namespace    http://tampermonkey.net/
// @version      4.0
// @updateURL    https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/simple-reddit.user.js
// @downloadURL  https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/simple-reddit.user.js
// @description  Hide home/popular/all; subreddits, posts, search, and user pages allowed; compact title-only feeds; fresh ZenQuotes quote on homepage; muted images, capped feeds, session timer
// @match        https://www.reddit.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      zenquotes.io
// @run-at       document-start
// ==/UserScript==

(function () {
    "use strict";

    // =====================================================================
    // SETTINGS: tweak these
    // =====================================================================
    const CONFIG = {
        imageSaturation: 0.2,     // 0 = full grayscale, 1 = normal color
        maxPostsPerFeed: 25,      // stop the feed after this many posts (0 = no limit)
        sessionLimitMinutes: 20,  // show a "time's up" screen after this long (0 = off)
        snoozeMinutes: 5,         // how long "a few more minutes" lasts
        sessionGapMinutes: 30,    // away this long = new session, timer resets

        // Links shown under the quote on the homepage
        homeLinks: [
            { label: "Read the news instead →", url: "https://news.grahamhagenah.com" },
        ],
    };

    // --- Pages that are allowed through (everything else shows the quote) ---
    // Home, Popular, All, Explore etc. are blocked.
    const ALLOWED_PATHS = [
        /^\/r\/(?!popular\/?$|all\/?$)[^/]+/,  // subreddits + posts (not r/popular or r/all)
        /^\/search/,                           // search results
        /^\/(user|u)\/[^/]+/,                  // user pages
    ];

    function isAllowedPage() {
        return ALLOWED_PATHS.some((re) => re.test(window.location.pathname));
    }

    // --- Inject CSS ---
    const style = document.createElement("style");
    style.textContent = `
        body {
            padding-top: 76px;
        }

        body.blocked *:not(#quote-box):not(#quote-box *) {
            display: none !important;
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

        /* Homepage: quote + shortcuts, centered with breathing room on any screen */
        #quote-box {
            position: fixed;
            inset: 76px 0 0 0;
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 28px;
            padding: 32px max(28px, 6vw) 48px;
            overflow-y: auto;
            text-align: center;
            color: var(--color-neutral-content-strong, #ffffff);
            transition: opacity 0.3s;
        }

        #quote-box.loading {
            opacity: 0;
        }

        #quote-box .quote-text {
            max-width: 680px;
            font-family: ui-serif, Georgia, "Times New Roman", serif;
            font-size: clamp(1.6rem, 6.5vw, 2.4rem);
            line-height: 1.35;
            text-wrap: balance;
        }

        #quote-box .quote-author {
            font-size: clamp(1.05rem, 4vw, 1.25rem);
        }

        #quote-box .quote-author a {
            color: #ff4500;
            text-decoration: none;
        }

        #quote-box .quote-author a:hover {
            text-decoration: underline;
        }

        #quote-box .home-links {
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 10px;
            max-width: 560px;
            margin-top: 12px;
        }

        /* Call to action: go read something better */
        #quote-box .home-links a {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 16px 28px;
            border-radius: 50px;
            background-color: #ff4500;
            color: #fff;
            font-size: 1.1rem;
            font-weight: 600;
            text-decoration: none;
            box-shadow: 0 6px 20px #ff450040;
            transition: transform 0.15s, background-color 0.15s;
        }

        #quote-box .home-links a:active,
        #quote-box .home-links a:hover {
            background-color: #ff5a1f;
            transform: translateY(-1px);
        }

        #quote-box .quote-credit {
            font-size: 0.75rem;
            opacity: 0.4;
        }

        #quote-box .quote-credit a {
            color: inherit;
        }

        #custom-reddit-header {
            width: 100%;
            text-align: center;
            padding: 12px;
            position: absolute; /* scrolls away with the page instead of sticking */
            top: 0;
            left: 0;
            z-index: 10;
            box-shadow: rgb(0 0 0 / 20%) 0px 7px 29px 0px;
            -webkit-backdrop-filter: blur(16px);
            backdrop-filter: blur(16px);
            background-color: #0e111370;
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
            height: 52px;
            padding: 0 24px;
            font-size: 18px;
            border: 1px solid #ffffff1f;
            border-radius: 50px;
            width: min(560px, 100%);
            background-color: #ffffff12;
            color: white;
            margin: 0;
            transition: background-color 0.15s, border-color 0.15s;
        }

        #custom-reddit-header input[type="text"]::placeholder {
            color: #ffffff80;
        }

        #custom-reddit-header input[type="text"]:focus {
            outline: none;
            background-color: #ffffff1f;
            border-color: #ff4500;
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
                height: 50px;
            }

            #custom-reddit-header {
                padding: 10px 12px;
            }

            #pdp-credit-bar {
                margin-top: -10px;
            }

            .pt-\\[var\\(--page-y-padding\\)\\] {
                padding-top: 0;
            }
        }
    `;
    document.documentElement.appendChild(style);

    // =====================================================================
    // QUOTES
    // Pulls batches of 50 from ZenQuotes, stores them, and uses one per
    // homepage visit, so you rarely see a repeat and stay well under the
    // free tier's rate limit. Falls back to the local list if offline.
    // =====================================================================
    const fallbackQuotes = [
        [`The ability to do nothing is actually the ultimate form of freedom.`, "Naval Ravikant"],
        [`Clarity comes from subtraction.`, "Greg McKeown"],
        [`Almost everything will work again if you unplug it for a few minutes… including you.`, "Anne Lamott"],
        [`Less, but better.`, "Dieter Rams"],
        [`It is not daily increase but daily decrease; hack away the unessential.`, "Bruce Lee"],
        [`A man is rich in proportion to the number of things he can afford to let alone.`, "Henry David Thoreau"],
        [`You have power over your mind — not outside events. Realize this, and you will find strength.`, "Marcus Aurelius"],
        [`The things you own end up owning you.`, "Chuck Palahniuk"],
        [`Perfection is achieved not when there is nothing more to add, but when there is nothing left to take away.`, "Antoine de Saint-Exupéry"],
        [`Wealth consists not in having great possessions, but in having few wants.`, "Epictetus"],
    ];

    const QUEUE_KEY = "quoteQueue";
    const REFILL_BELOW = 5;
    let refilling = null;

    function fetchQuoteBatch() {
        return new Promise((resolve) => {
            GM_xmlhttpRequest({
                method: "GET",
                url: "https://zenquotes.io/api/quotes",
                timeout: 5000,
                onload: (res) => {
                    try {
                        const data = JSON.parse(res.responseText);
                        // ZenQuotes returns a fake "too many requests" quote when rate-limited
                        const clean = data
                            .filter((d) => d.q && d.a && d.a !== "zenquotes.io")
                            .map((d) => [d.q.trim(), d.a.trim()]);
                        resolve(clean);
                    } catch {
                        resolve([]);
                    }
                },
                onerror: () => resolve([]),
                ontimeout: () => resolve([]),
            });
        });
    }

    function refillQueue() {
        if (refilling) return refilling;
        refilling = fetchQuoteBatch().then((batch) => {
            const queue = GM_getValue(QUEUE_KEY, []);
            GM_setValue(QUEUE_KEY, queue.concat(batch));
            refilling = null;
        });
        return refilling;
    }

    async function nextQuote() {
        let queue = GM_getValue(QUEUE_KEY, []);
        if (queue.length === 0) {
            await refillQueue();
            queue = GM_getValue(QUEUE_KEY, []);
        }

        let quote;
        if (queue.length > 0) {
            quote = queue.shift();
            GM_setValue(QUEUE_KEY, queue);
        } else {
            quote = fallbackQuotes[Math.floor(Math.random() * fallbackQuotes.length)];
        }

        if (queue.length < REFILL_BELOW) refillQueue(); // top up in the background
        return quote;
    }

    function showQuote() {
        // Create the box right away (so we never add two), then fill it in
        const quoteBox = document.createElement("div");
        quoteBox.id = "quote-box";
        quoteBox.className = "loading";
        document.body.appendChild(quoteBox);

        nextQuote().then(([text, author]) => {
            const quoteText = document.createElement("div");
            quoteText.className = "quote-text";
            quoteText.textContent = `“${text}”`;

            const authorLine = document.createElement("div");
            authorLine.className = "quote-author";
            const authorLink = document.createElement("a");
            authorLink.href = `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(author)}`;
            authorLink.target = "_blank";
            authorLink.rel = "noopener noreferrer";
            authorLink.textContent = author;
            authorLine.append("— ", authorLink);

            quoteBox.append(quoteText, authorLine);

            // Links from CONFIG.homeLinks
            if (CONFIG.homeLinks.length) {
                const links = document.createElement("nav");
                links.className = "home-links";
                CONFIG.homeLinks.forEach(({ label, url }) => {
                    const a = document.createElement("a");
                    a.href = url;
                    a.textContent = label;
                    links.append(a);
                });
                quoteBox.append(links);
            }

            const credit = document.createElement("div");
            credit.className = "quote-credit";
            const creditLink = document.createElement("a");
            creditLink.href = "https://zenquotes.io/";
            creditLink.target = "_blank";
            creditLink.rel = "noopener noreferrer";
            creditLink.textContent = "ZenQuotes API";
            credit.append("Quotes provided by ", creditLink);
            quoteBox.append(credit);

            quoteBox.classList.remove("loading");
        });
    }

    // =====================================================================
    // HOMEPAGE BLOCK
    // =====================================================================
    function applyBlockState() {
        const body = document.body;
        if (!body) return;

        const quote = document.getElementById("quote-box");

        if (isAllowedPage()) {
            body.classList.remove("blocked");
            if (quote) quote.remove();
        } else {
            body.classList.add("blocked");
            if (!quote) showQuote();
        }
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

    new MutationObserver(scheduleUpdate).observe(document.documentElement, {
        childList: true,
        subtree: true,
    });
    window.addEventListener("popstate", scheduleUpdate);
    document.addEventListener("DOMContentLoaded", scheduleUpdate);
    document.addEventListener("visibilitychange", sessionTick);
    setInterval(sessionTick, 30000);

    scheduleUpdate();
    sessionTick();
})();
