// ==UserScript==
// @name         LessWrong, plain
// @namespace    http://tampermonkey.net/
// @version      1.2
// @updateURL    https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/lesswrong-plain.user.js
// @downloadURL  https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/lesswrong-plain.user.js
// @description  LessWrong as plain monospace text in grays, like Simple Reddit's plain view: the front page as Recent posts, quick takes and your feed, posts as a karma column and titles, a post as plain text, comments indented and foldable, j/k to move
// @match        https://www.lesswrong.com/*
// @match        https://lesswrong.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
    "use strict";

    // Pages that get the plain view: the front page and All Posts as lists, and a post with its comments. The
    // rest (a user's page, a tag, sequences, the editor) stays as LessWrong draws it.
    const path = window.location.pathname;
    const API = "/graphql";  // LessWrong's own API, on the same site, so it sees who's logged in
    const LISTS = { "/": "home", "/allPosts": "all" };
    // The post pinned to the top of the front page for anyone not logged in
    const WELCOME = "bJ2haLkcGeLtTWaD5";
    const kind = path in LISTS ? "list" : /^\/posts\/[^/]+/.test(path) ? "item" : null;
    if (!kind) return;

    // Hidden from the first moment so LessWrong's page doesn't flash up; it comes back on its own if the plain
    // view can't be built
    const style = document.createElement("style");
    style.textContent = `
        /* The plain view: covers LW's page */
        html.sr-terminal, html.sr-terminal body { background: #0b0b0b !important; }
        /* LW's page under the list: out of sight and out of reach of the mouse, so nothing of it (a fixed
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
        #sr-term .sr-prompt::after { content: "_"; margin-left: .2ch; animation: sr-blink 1.1s steps(1) infinite; }
        #sr-term .sr-sorts { display: flex; gap: 1.5ch; }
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
        /* "open on LW": LW's own page back, and a way back to plain */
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
        @media (max-width: 600px) {
            #sr-term { font-size: 13px; padding-left: 12px; padding-right: 12px; }
            #sr-term .sr-head { gap: 1.5ch; }
            #sr-term .sr-list a { column-gap: 1.2ch; padding-left: .5ch; padding-right: .5ch; }
            #sr-term .sr-c, #sr-term .sr-more { margin-left: calc(var(--depth, 0) * 1.2ch); padding-left: 1ch; }
        }
        #sr-term .sr-rows { max-width: 88ch; margin: 0 auto; }
        #sr-term a.sr-title:visited { color: #8c8c8c; }
        #sr-term .sr-row { display: grid; grid-template-columns: max-content 1fr; column-gap: 2ch; padding: 6px 1ch; border-left: 1px solid transparent; }
        #sr-term .sr-row .sr-meta a:hover, #sr-term .sr-row .sr-title:hover { color: #ffffff; }
        #sr-term .sr-sel.sr-row { background: #141414; border-left-color: #8a8a8a; }
        #sr-term .sr-sel .sr-title { color: #ffffff; }
        #sr-term .sr-more-link { display: block; max-width: 88ch; margin: 14px auto 0; text-align: center; color: #9a9a9a; }
        #sr-term .sr-more-link:hover { color: #e6e6e6; }
        #sr-term .sr-reddit { padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
        #sr-term .sr-reddit:hover { color: #e6e6e6; }
        @keyframes sr-blink { 50% { opacity: 0; } }
        #sr-term .sr-post .sr-text p { line-height: 1.7; }
        /* The front page: recent posts, quick takes and the feed, one after another */
        #sr-term .sr-section { max-width: 88ch; margin: 26px auto 6px; padding: 0 1ch; font: inherit; font-size: 12px; font-weight: normal; color: #5e5e5e; letter-spacing: .08em; text-transform: uppercase; scroll-margin-top: 24px; }
        #sr-term .sr-section:first-of-type { margin-top: 0; }
        #sr-term .sr-row.sr-says .sr-score { grid-row: span 3; }
        #sr-term .sr-says .sr-title { color: #b0b0b0; }
        #sr-term .sr-says .sr-text { grid-column: 2; margin-top: 2px; color: #a8a8a8; cursor: pointer; }
        #sr-term .sr-says .sr-text p, #sr-term .sr-says .sr-text ul, #sr-term .sr-says .sr-text ol, #sr-term .sr-says .sr-text blockquote { margin: .15em 0; }
        #sr-term .sr-says:not(.sr-open) .sr-text { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
        #sr-term .sr-waiting { max-width: 88ch; margin: 0 auto; padding: 6px 1ch; color: #4f4f4f; }
    `;
    const root = document.documentElement;
    root.append(style);
    root.classList.add("sr-terminal");
    setTimeout(() => { if (!document.getElementById("sr-term")) root.classList.remove("sr-terminal"); }, 6000);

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
                    const media = node.closest("a")?.href || node.querySelector?.("img, source")?.src || node.src || "";
                    if (to.closest?.("a") || !media) { to.append(tag === "VIDEO" ? "[video]" : "[image]"); continue; }
                    const a = document.createElement("a");
                    a.href = media;
                    a.textContent = tag === "VIDEO" || tag.startsWith("SHREDDIT-PLAYER") ? "[video]" : "[image]";
                    to.append(a);
                    continue;
                }
                if (["SCRIPT", "STYLE", "BUTTON", "SVG", "TEMPLATE", "FACEPLATE-TRACKER"].includes(tag) && !node.textContent.trim()) continue;
                if (["SCRIPT", "STYLE", "TEMPLATE", "SVG"].includes(tag)) continue;
                if (!KEEP.has(tag)) { walk(node, to); continue; }
                const el = document.createElement(tag === "DIV" || tag === "SPAN" ? (tag === "DIV" ? "div" : "span") : tag.toLowerCase());
                if (tag === "A" && /^https?:/.test(node.href)) el.href = node.href;
                walk(node, el);
                to.append(el);
            }
        };
        walk(source, out);
        return out;
    }


    function ago(stamp) {
        const minutes = Math.max(0, (Date.now() - Date.parse(`${stamp}${/Z|[+-]\d\d:?\d\d$/.test(stamp) ? "" : "Z"}`)) / 60000);
        if (!isFinite(minutes)) return "";
        if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
        if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
        if (minutes < 60 * 24 * 60) return `${Math.round(minutes / 60 / 24)}d`;
        if (minutes < 60 * 24 * 365) return `${Math.round(minutes / 60 / 24 / 30)}mo`;
        return `${Math.round(minutes / 60 / 24 / 365)}y`;
    }

    const el = (tag, { dataset, ...props } = {}, ...children) => {
        const node = document.createElement(tag);
        Object.assign(node, props);
        Object.assign(node.dataset, dataset || {});
        node.append(...children.filter((c) => c !== null && c !== undefined && c !== ""));
        return node;
    };

    const text = (node) => (node?.textContent || "").replace(/\s+/g, " ").trim();

    function header(prompt) {
        const current = LISTS[path] || "";
        const sorts = el("span", { className: "sr-sorts" });
        const links = current === "home"
            ? [["recent", "#sr-recent"], ["quick takes", "#sr-takes"], ["feed", "#sr-feed"], ["all", "/allPosts"]]
            : [["home", "/"], ["all", "/allPosts"]];
        for (const [label, href] of links) {
            const link = el("a", { href, textContent: label, className: current === label ? "sr-on" : "" });
            // A section further down the front page: scrolled to within the plain view
            if (href.startsWith("#")) link.addEventListener("click", (event) => {
                event.preventDefault();
                document.getElementById(href.slice(1))?.scrollIntoView({ block: "start" });
            });
            sorts.append(link);
        }
        const original = el("button", { type: "button", className: "sr-home sr-reddit", textContent: "open on LW" });
        original.addEventListener("click", () => root.classList.add("sr-show-reddit"));
        return el("div", { className: "sr-head" }, el("span", { className: "sr-prompt", textContent: prompt }), sorts, original);
    }

    let built = false;
    function build() {
        if (built) return true;
        const view = el("div", { id: "sr-term", tabIndex: -1 });
        const ok = kind === "list" ? buildList(view) : buildItem(view);
        if (!ok) return false;
        show(view);
        return true;
    }

    // The plain view goes up, over LW's page, with its keys
    function show(view) {
        built = true;
        const plainButton = el("button", { id: "sr-plain", type: "button", textContent: "[ plain ]" });
        plainButton.addEventListener("click", () => root.classList.remove("sr-show-reddit"));
        root.append(view, plainButton);
        view.focus({ preventScroll: true });
        document.addEventListener("keydown", (event) => {
            if (root.classList.contains("sr-show-reddit") || event.target.closest?.("input, textarea, [contenteditable]")) return;
            onKey(event, view);
        });
    }

    // One post as a row: karma, title, and a dim line of author, when and how many comments
    function postRow({ href, title, karma, authors, when, comments }) {
        const base = href.split("#")[0];
        const meta = el("span", { className: "sr-meta" });
        const bits = [[...new Set(authors)].join(", "), when && ago(when)].filter(Boolean);
        meta.append(bits.join(" · "));
        if (comments) {
            if (bits.length) meta.append(" · ");
            meta.append(el("a", { href: `${base}#comments`, textContent: `${comments} comment${String(comments) === "1" ? "" : "s"}` }));
        }
        return el("div", { className: "sr-row", dataset: { comments: `${base}#comments` } },
            el("span", { className: "sr-score", textContent: /^-?\d+$/.test(String(karma)) ? String(karma) : "" }),
            el("a", { className: "sr-title", href, textContent: title }),
            meta);
    }

    // Something someone wrote (a quick take, a comment in the feed): who, as the line to open it by, then the
    // first few lines of it, which open out in place when clicked
    function saysRow({ href, who, karma, when, after, html }) {
        const body = srPlainText(new DOMParser().parseFromString(html || "", "text/html").body);
        const row = el("div", { className: "sr-row sr-says" },
            el("span", { className: "sr-score", textContent: Number.isFinite(karma) ? String(karma) : "" }),
            el("a", { className: "sr-title", href, textContent: who }),
            el("span", { className: "sr-meta", textContent: [when && ago(when), after].filter(Boolean).join(" · ") }),
            body);
        body.addEventListener("click", (event) => { if (!event.target.closest("a")) row.classList.toggle("sr-open"); });
        return row;
    }

    // A list's posts as LW drew them, each once, in the page's order, leaving out pinned posts. The "more from"
    // lists under a post aren't on these pages.
    function pagePostRows() {
        const seen = new Set();
        const rows = [];
        for (const item of document.querySelectorAll(".LWPostsItem-root")) {
            const titleLink = item.querySelector(".PostsTitle-root a[href*='/posts/']");
            if (!titleLink || seen.has(titleLink.href) || titleLink.href.includes(`/posts/${WELCOME}/`)) continue;
            if (item.querySelector(".PostsTitle-sticky, [class*='stickyIcon']")) continue;
            seen.add(titleLink.href);
            rows.push(postRow({
                href: titleLink.href,
                title: text(titleLink),
                karma: text(item.querySelector(".LWPostsItem-postsItem > .Typography-root .LWTooltip-root, .LWPostsItem-postsItem .LWTooltip-root")),
                authors: [...item.querySelectorAll(".LWPostsItem-interaction .UsersNameDisplay-noColor, .PostsUserAndCoauthors-lengthLimited a")].map(text),
                when: item.querySelector("time[datetime]")?.getAttribute("datetime") || "",
                comments: text(item.querySelector(".PostsItemComments-commentCount")),
            }));
        }
        return rows;
    }

    // The karma column, as wide as its widest number
    function padScores(view) {
        const scores = [...view.querySelectorAll(".sr-score")];
        scores.forEach((s) => { s.textContent = s.textContent.trim(); });
        const width = Math.max(3, ...scores.map((s) => s.textContent.length));
        scores.forEach((s) => { s.textContent = s.textContent.padStart(width, " "); });
    }

    function rowsReady(view, rows) {
        rows.forEach((r) => r.addEventListener("mouseenter", () => select(view, r)));
        padScores(view);
    }

    // All Posts: the posts as LW drew them
    function buildList(view) {
        const rows = pagePostRows();
        if (!rows.length) return false;
        rows[0].classList.add("sr-sel");
        view.append(header(LISTS[path] === "all" ? "> lesswrong / all posts" : "> lesswrong"),
            el("div", { className: "sr-rows" }, ...rows),
            el("div", { className: "sr-end", textContent: `-- ${rows.length} posts --` }));
        rowsReady(view, rows);
        return true;
    }

    async function ask(query, variables) {
        const response = await fetch(API, { method: "POST", credentials: "include",
            headers: { "content-type": "application/json" }, body: JSON.stringify({ query, variables }) });
        const answer = await response.json();
        if (!answer.data) throw new Error(answer.errors?.[0]?.message || "no answer");
        return answer.data;
    }

    const POST_FIELDS = "_id title pageUrl postedAt baseScore commentCount sticky user { displayName } coauthors { displayName }";
    const fromPost = (p) => postRow({ href: p.pageUrl, title: p.title, karma: p.baseScore, when: p.postedAt,
        authors: [p.user, ...(p.coauthors || [])].filter(Boolean).map((u) => u.displayName), comments: p.commentCount || "" });
    const replies = (n) => (n ? `${n} repl${n === 1 ? "y" : "ies"}` : "");

    // The front page, from LW's own API rather than its page: Recent (LW's own "Recent" tab, with your front page
    // filters if you're logged in), quick takes, and your feed. Pinned posts are left out. If the API doesn't
    // answer, the posts on LW's page stand in for Recent.
    async function buildHome() {
        const view = el("div", { id: "sr-term", tabIndex: -1 });
        const takes = ask(`query ($terms: JSON) { comments(input: { terms: $terms }) { results {
                _id postedAt baseScore descendentCount pageUrl user { displayName } contents { html } } } }`,
            { terms: { view: "shortformFrontpage", limit: 10 } }).then((d) => d.comments.results);
        const feed = ask(`query ($limit: Int, $sessionId: String) { UltraFeed(limit: $limit, sessionId: $sessionId) { results {
                type
                feedPost { post { ${POST_FIELDS} } }
                feedCommentThread { post { title pageUrl } comments { _id postedAt baseScore pageUrl shortform user { displayName } contents { html } } }
            } } }`, { limit: 20, sessionId: Math.random().toString(36).slice(2) }).then((d) => d.UltraFeed.results);

        let recent = [];
        try {
            const me = await ask("{ currentUser { _id frontpageFilterSettings } }").then((d) => d.currentUser).catch(() => null);
            const filterSettings = me?.frontpageFilterSettings || { personalBlog: "Hidden" };
            const posts = await ask(`query ($terms: JSON) { posts(input: { terms: $terms }) { results { ${POST_FIELDS} } } }`,
                { terms: { view: "magic", forum: true, limit: 20, filterSettings } }).then((d) => d.posts.results);
            recent = posts.filter((p) => !p.sticky && p._id !== WELCOME).map(fromPost);
        } catch (e) { /* LW's page instead, below */ }
        if (!recent.length) {
            if (document.readyState === "loading") await new Promise((done) => document.addEventListener("DOMContentLoaded", done));
            await new Promise((done) => setTimeout(done, 300));
            recent = pagePostRows();
        }
        if (!recent.length) return false;

        recent[0].classList.add("sr-sel");
        const section = (id, title, rows) => [el("h2", { className: "sr-section", id, textContent: title }), el("div", { className: "sr-rows" }, ...rows)];
        const waiting = (id, title) => {
            const box = el("div", { className: "sr-rows" }, el("div", { className: "sr-waiting", textContent: "..." }));
            return { parts: [el("h2", { className: "sr-section", id, textContent: title }), box], box };
        };
        const takesPart = waiting("sr-takes", "quick takes");
        const feedPart = waiting("sr-feed", "your feed");
        view.append(header("> lesswrong"), ...section("sr-recent", "recent", recent), ...takesPart.parts, ...feedPart.parts);
        rowsReady(view, recent);
        show(view);

        // Each fills in when it comes, or goes if it can't
        const fill = (part, rows) => {
            if (!rows.length) { part.parts.forEach((p) => p.remove()); return; }
            part.box.replaceChildren(...rows);
            rowsReady(view, rows);
        };
        takes.then((list) => fill(takesPart, list.map((c) => saysRow({ href: c.pageUrl, who: c.user?.displayName || "[deleted]",
            karma: c.baseScore, when: c.postedAt, after: replies(c.descendentCount), html: c.contents?.html }))))
            .catch(() => fill(takesPart, []));
        feed.then((entries) => fill(feedPart, entries.flatMap((entry) => {
            if (entry.feedPost?.post) {
                const p = entry.feedPost.post;
                return p.sticky || p._id === WELCOME ? [] : [fromPost(p)];
            }
            const thread = entry.feedCommentThread;
            const first = thread?.comments?.[0];
            if (!first) return [];
            const more = thread.comments.length - 1;
            return [saysRow({ href: first.pageUrl, who: first.user?.displayName || "[deleted]", karma: first.baseScore, when: first.postedAt,
                after: [first.shortform ? "quick take" : thread.post?.title && `on ${thread.post.title}`, more > 0 && `+${more} in thread`].filter(Boolean).join(" · "),
                html: first.contents?.html })];
        }))).catch(() => fill(feedPart, []));
        return true;
    }

    // A post and its comments: the title, a dim line, the post as plain text, then the thread indented by depth
    function buildItem(view) {
        const title = document.querySelector(".PostsPageTitle-link, h1.PostsPageTitle-root, .LWPostsPageHeader-title h1");
        const body = document.querySelector("#postContent, .PostsPage-postContent");
        if (!title || !body) return false;
        const top = el("article", { className: "sr-post" });
        top.append(el("h1", { className: "sr-title", textContent: text(title) }));
        // The first post header is the post's; the page can hold another (a preview) further down
        const author = [...(document.querySelector(".LWPostsPageHeader-authorInfo")?.querySelectorAll("a.UsersNameDisplay-noColor") || [])].map(text);
        const when = document.querySelector(".PostsPageDate-date time, .LWPostsPageHeader-date time")?.getAttribute("datetime") || "";
        const readTime = text(document.querySelector(".LWPostsPageHeader-readTime, .ReadTime-root"));
        const karma = text(document.querySelector(".LWPostsPageHeaderTopRight-vote [class*='voteScore'], .PostsVoteDefault-voteScore"));
        const commentEls = [...document.querySelectorAll(".comments-node .CommentsItem-root")].filter((c) => !c.closest(".PostBottomRecommendations-section, .RecentDiscussionThread-root"));
        top.append(el("div", { className: "sr-meta", textContent: [[...new Set(author)].join(", "), when && ago(when),
            /^-?\d+$/.test(karma) ? `${karma} karma` : "", readTime,
            `${commentEls.length} comment${commentEls.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ") }));
        top.append(srPlainText(body));
        top.dataset.author = author[0] || "";

        const thread = el("div", { className: "sr-thread" });
        for (const item of commentEls) {
            const node = item.closest(".comments-node");
            let depth = 0;
            for (let up = node.parentElement?.closest(".comments-node"); up; up = up.parentElement?.closest(".comments-node")) depth++;
            depth = Math.min(depth, 12);
            const user = text(item.querySelector(".CommentsItemMeta-username")) || "[deleted]";
            const at = item.querySelector(".CommentsItemDate-root time")?.getAttribute("datetime") || "";
            const score = text(item.querySelector(".OverallVoteAxis-voteScore"));
            const bodyEl = item.querySelector(".CommentBody-root, .CommentsItem-body .ContentStyles-commentBody");
            const row = el("section", { className: "sr-c", dataset: { depth: String(depth), id: node.id } });
            row.style.setProperty("--depth", depth);
            const meta = el("div", { className: "sr-meta" }, el("span", { className: "sr-fold" }),
                [`${user}${user === top.dataset.author ? " (op)" : ""}`, at && ago(at), /^-?\d+$/.test(score) ? `${score} karma` : ""].filter(Boolean).join(" · "));
            meta.addEventListener("click", () => { row.classList.toggle("sr-folded"); refold(thread); });
            row.append(meta, bodyEl ? srPlainText(bodyEl) : el("div", { className: "sr-text", textContent: "[collapsed on LessWrong]" }));
            // Collapsed on LessWrong (usually low karma): folded here too, replies and all
            if (text(item.querySelector(".CommentsItemMeta-collapseCharacter")) === "+") row.classList.add("sr-folded");
            row.addEventListener("mouseenter", () => select(view, row));
            thread.append(row);
        }
        refold(thread);
        view.append(header("> lesswrong / post"), top, thread,
            el("div", { className: "sr-end", textContent: `-- ${commentEls.length} comment${commentEls.length === 1 ? "" : "s"} --` }));
        return true;
    }

    // Hide everything under a folded comment: the rows after it that are deeper than it
    function refold(thread) {
        let hideBelow = Infinity;
        for (const row of thread.children) {
            const depth = Number(row.dataset.depth);
            if (depth <= hideBelow) hideBelow = Infinity;
            row.hidden = depth > hideBelow;
            if (!row.hidden && row.classList.contains("sr-folded")) hideBelow = depth;
        }
    }

    function select(view, row) {
        view.querySelectorAll(".sr-sel").forEach((x) => x.classList.remove("sr-sel"));
        row.classList.add("sr-sel");
    }

    // j/k move; on a list Enter opens the story and c its comments; in a thread Enter folds
    function onKey(event, view) {
        if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
        const rows = [...view.querySelectorAll(".sr-row, .sr-c")].filter((r) => !r.hidden);
        const current = view.querySelector(".sr-sel");
        const at = rows.indexOf(current);
        const go = (row) => { if (row) { select(view, row); row.scrollIntoView({ block: "nearest" }); } };
        if (event.key === "j" || event.key === "ArrowDown") go(rows[at + 1] || (at < 0 ? rows[0] : null));
        else if (event.key === "k" || event.key === "ArrowUp") go(rows[at - 1]);
        else if (event.key === "Enter" && current?.classList.contains("sr-row")) window.location.href = current.querySelector(".sr-title").href;
        else if (event.key === "c" && current?.dataset.comments) window.location.href = current.dataset.comments;
        else if (event.key === "o" && current?.classList.contains("sr-says")) current.classList.toggle("sr-open");
        else if (event.key === "Enter" && current?.classList.contains("sr-c")) { current.classList.toggle("sr-folded"); refold(view.querySelector(".sr-thread")); }
        else return;
        event.preventDefault();
    }

    // LessWrong fills in parts of the page with scripts after it loads, so try when it's ready and again after
    const attempt = () => { if (!build()) setTimeout(() => build() || root.classList.remove("sr-terminal"), 2000); };
    if (LISTS[path] === "home") buildHome().then((ok) => ok || root.classList.remove("sr-terminal"), () => root.classList.remove("sr-terminal"));
    else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attempt);
    else attempt();
})();
