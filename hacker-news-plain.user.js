// ==UserScript==
// @name         Hacker News, plain
// @namespace    http://tampermonkey.net/
// @version      1.0
// @updateURL    https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/hacker-news-plain.user.js
// @downloadURL  https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/hacker-news-plain.user.js
// @description  Hacker News as plain monospace text in grays, like Simple Reddit's plain view: stories as a score column and titles, threads indented and foldable, j/k to move
// @match        https://news.ycombinator.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
    "use strict";

    // Pages that get the plain view: story lists and a story with its comments. The rest (a user's page,
    // login, reply, submit) stay as Hacker News draws them.
    const LISTS = { "/": "top", "/news": "top", "/newest": "new", "/best": "best", "/ask": "ask", "/show": "show",
                    "/front": "past", "/jobs": "jobs", "/shownew": "show", "/asknew": "ask" };
    const path = window.location.pathname;
    const kind = path in LISTS ? "list" : path === "/item" ? "item" : null;
    if (!kind) return;

    // Hidden from the first moment, so HN's own page doesn't flash up before the plain one; it comes back on
    // its own if the plain view can't be built
    const style = document.createElement("style");
    style.textContent = `
        /* The plain view: covers HN's page */
        html.sr-terminal, html.sr-terminal body { background: #0b0b0b !important; }
        /* HN's page under the list: out of sight and out of reach of the mouse, so nothing of it (a fixed
           bar, an invisible layer on desktop) can catch a click meant for the list. It still loads posts. */
        html.sr-terminal body { visibility: hidden !important; pointer-events: none !important; }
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
        /* "open on HN": HN's own page back, and a way back to plain */
        html.sr-show-reddit #sr-term { display: none; }
        html.sr-show-reddit body { visibility: visible !important; pointer-events: auto !important; }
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
    `;
    const root = document.documentElement;
    root.append(style);
    root.classList.add("sr-terminal");
    setTimeout(() => { if (!document.getElementById("sr-term")) root.classList.remove("sr-terminal"); }, 4000);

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
                if (tag === "A" && node.getAttribute("href")) el.href = node.href;
                walk(node, el);
                to.append(el);
            }
        };
        walk(source, out);
        return out;
    }


    function ago(stamp) {
        // HN's ages are UTC without a zone
        const minutes = Math.max(0, (Date.now() - Date.parse(`${stamp}${/Z|[+-]\d\d:?\d\d$/.test(stamp) ? "" : "Z"}`)) / 60000);
        if (!isFinite(minutes)) return "";
        if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
        if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
        if (minutes < 60 * 24 * 60) return `${Math.round(minutes / 60 / 24)}d`;
        return `${Math.round(minutes / 60 / 24 / 30)}mo`;
    }

    const el = (tag, { dataset, ...props } = {}, ...children) => {
        const node = document.createElement(tag);
        Object.assign(node, props);
        Object.assign(node.dataset, dataset || {});
        node.append(...children.filter((c) => c !== null && c !== undefined && c !== ""));
        return node;
    };

    function header(prompt) {
        const current = LISTS[path] || "";
        const sorts = el("span", { className: "sr-sorts" });
        for (const [label, href] of [["top", "news"], ["new", "newest"], ["best", "best"], ["ask", "ask"], ["show", "show"]]) {
            sorts.append(el("a", { href, textContent: label, className: current === label ? "sr-on" : "" }));
        }
        const original = el("button", { type: "button", className: "sr-home sr-reddit", textContent: "open on HN" });
        original.addEventListener("click", () => root.classList.add("sr-show-reddit"));
        return el("div", { className: "sr-head" }, el("span", { className: "sr-prompt", textContent: prompt }), sorts, original);
    }

    function build() {
        const view = el("div", { id: "sr-term", tabIndex: -1 });
        const plain = el("button", { id: "sr-plain", type: "button", textContent: "[ plain ]" });
        plain.addEventListener("click", () => root.classList.remove("sr-show-reddit"));
        const ok = kind === "list" ? buildList(view) : buildItem(view);
        if (!ok) { root.classList.remove("sr-terminal"); return; }  // couldn't read the page: HN's own stays
        root.append(view, plain);
        view.focus({ preventScroll: true });
        document.addEventListener("keydown", (event) => {
            if (root.classList.contains("sr-show-reddit") || event.target.closest?.("input, textarea, [contenteditable]")) return;
            onKey(event, view);
        });
    }

    // A list of stories: points, title, and a dim line of who, when, how many comments and the site
    function buildList(view) {
        const stories = [...document.querySelectorAll("tr.athing")].filter((tr) => tr.querySelector(".titleline"));
        if (!stories.length) return false;
        const rows = stories.map((tr) => {
            const sub = tr.nextElementSibling;
            const titleLink = tr.querySelector(".titleline > a");
            const site = tr.querySelector(".sitestr")?.textContent || "";
            const points = (sub?.querySelector(".score")?.textContent || "").replace(/\D+/g, "");
            const user = sub?.querySelector('a.hnuser, a[href^="user?id="]')?.textContent || "";
            const age = sub?.querySelector(".age")?.getAttribute("title")?.split(" ")[0] || "";
            const commentsLink = [...(sub?.querySelectorAll("a") || [])].find((a) => /comment|discuss/.test(a.textContent));
            const count = commentsLink ? (commentsLink.textContent.match(/\d+/)?.[0] || "0") : null;
            const meta = el("span", { className: "sr-meta" });
            const bits = [user && `${user}`, age && ago(age)].filter(Boolean);
            meta.append(bits.join(" \u00b7 "));
            if (commentsLink) {
                if (bits.length) meta.append(" \u00b7 ");
                meta.append(el("a", { href: commentsLink.href, textContent: `${count} comment${count === "1" ? "" : "s"}` }));
            }
            if (site) meta.append(` \u00b7 ${site}`);
            return el("div", { className: "sr-row", dataset: { comments: commentsLink?.href || titleLink.href } },
                el("span", { className: "sr-score", textContent: points }),
                el("a", { className: "sr-title", href: titleLink.href, textContent: titleLink.textContent }),
                meta);
        });
        const width = Math.max(3, ...rows.map((r) => r.firstChild.textContent.length));
        rows.forEach((r) => { r.firstChild.textContent = r.firstChild.textContent.padStart(width, " "); });
        rows[0].classList.add("sr-sel");
        rows.forEach((r) => r.addEventListener("mouseenter", () => select(view, r)));
        const list = el("div", { className: "sr-rows" }, ...rows);
        const more = document.querySelector("a.morelink");
        view.append(header("> hacker news"), list,
            more ? el("a", { className: "sr-more-link", href: more.href, textContent: "more ->" }) : "",
            el("div", { className: "sr-end", textContent: `-- ${rows.length} stories --` }));
        return true;
    }

    // A story and its comments: the title, a dim line, any text, then the thread indented by depth
    function buildItem(view) {
        const fat = document.querySelector("table.fatitem");
        const titleLink = fat?.querySelector(".titleline > a");
        const comments = [...document.querySelectorAll("tr.athing.comtr")];
        if (!fat || (!titleLink && !comments.length)) return false;
        const top = el("article", { className: "sr-post" });
        if (titleLink) {
            top.append(el("h1", { className: "sr-title" }, el("a", { href: titleLink.href, textContent: titleLink.textContent })));
            const sub = fat.querySelector(".subtext");
            const points = sub?.querySelector(".score")?.textContent || "";
            const user = sub?.querySelector('a.hnuser, a[href^="user?id="]')?.textContent || "";
            const age = sub?.querySelector(".age")?.getAttribute("title")?.split(" ")[0] || "";
            const site = fat.querySelector(".sitestr")?.textContent || "";
            top.append(el("div", { className: "sr-meta", textContent: [user, age && ago(age), points,
                `${comments.length} comment${comments.length === 1 ? "" : "s"}`].filter(Boolean).join(" \u00b7 ") }));
            if (site) top.append(el("a", { className: "sr-link", href: titleLink.href, textContent: `-> ${site}` }));
            const text = fat.querySelector(".toptext");
            if (text && text.textContent.trim()) top.append(srPlainText(text));
            top.dataset.author = user;
        } else {
            // A single comment's page: show its own text as the post
            top.append(el("div", { className: "sr-meta", textContent: "a comment and its replies" }));
        }
        const thread = el("div", { className: "sr-thread" });
        for (const tr of comments) {
            const depth = Math.min(Number(tr.querySelector("td.ind")?.getAttribute("indent")) || 0, 12);
            const user = tr.querySelector('a.hnuser, a[href^="user?id="]')?.textContent || "[deleted]";
            const age = tr.querySelector(".age")?.getAttribute("title")?.split(" ")[0] || "";
            const textEl = tr.querySelector(".commtext");
            const row = el("section", { className: "sr-c", dataset: { depth: String(depth), id: tr.id } });
            row.style.setProperty("--depth", depth);
            const meta = el("div", { className: "sr-meta" }, el("span", { className: "sr-fold" }),
                [`${user}${user === top.dataset.author ? " (op)" : ""}`, age && ago(age)].filter(Boolean).join(" \u00b7 "));
            meta.addEventListener("click", () => { row.classList.toggle("sr-folded"); refold(thread); });
            row.append(meta, textEl ? srPlainText(textEl) : el("div", { className: "sr-text", textContent: "[deleted]" }));
            row.addEventListener("mouseenter", () => select(view, row));
            thread.append(row);
        }
        const more = document.querySelector("a.morelink");
        view.append(header("> hacker news / comments"), top, thread,
            more ? el("a", { className: "sr-more-link", href: more.href, textContent: "more comments ->" }) : "",
            el("div", { className: "sr-end", textContent: `-- ${comments.length} comment${comments.length === 1 ? "" : "s"} --` }));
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
        else if (event.key === "c" && current?.classList.contains("sr-row")) window.location.href = current.dataset.comments;
        else if (event.key === "Enter" && current?.classList.contains("sr-c")) { current.classList.toggle("sr-folded"); refold(view.querySelector(".sr-thread")); }
        else return;
        event.preventDefault();
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
    else build();
})();
