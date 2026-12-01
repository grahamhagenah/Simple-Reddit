// ==UserScript==
// @name         New York Times, plain
// @namespace    http://tampermonkey.net/
// @version      1.4
// @updateURL    https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/nytimes-plain.user.js
// @downloadURL  https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/nytimes-plain.user.js
// @description  The New York Times as plain monospace text in grays, like Simple Reddit's plain view: the front page as a list of headlines, articles as plain paragraphs. Only rearranges what NYT already shows you; the paywall is untouched.
// @match        https://www.nytimes.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
    "use strict";

    // Pages that get the plain view: the front page and section fronts, and articles. Everything else (games,
    // cooking, account, live blogs, interactives) stays as NYT draws it.
    const path = window.location.pathname;
    const kind = path === "/" || /^\/section\//.test(path) ? "front"
        : /^\/\d{4}\/\d\d\/\d\d\/(?!.*\/interactive\/).+\.html$/.test(path) ? "article" : null;
    if (!kind) return;

    // Hidden from the first moment so NYT's page doesn't flash up; it comes back on its own if the plain view
    // can't be built
    const style = document.createElement("style");
    style.textContent = `
        /* The plain view: covers NYT's page */
        html.sr-terminal, html.sr-terminal body { background: #0b0b0b !important; }
        /* NYT's page under the list: out of sight and out of reach of the mouse, so nothing of it (a fixed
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
        /* "open on NYT": NYT's own page back, and a way back to plain */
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
        #sr-term .sr-row { grid-template-columns: 1fr; }
        #sr-term .sr-kicker { color: #6f6f6f; }
        #sr-term .sr-summary { color: #8f8f8f; font-size: 13px; margin-top: 2px; }
        #sr-term .sr-article { max-width: 72ch; margin: 0 auto; padding: 0 1ch; }
        #sr-term .sr-article .sr-title { margin: 0 0 8px; font: inherit; font-size: 18px; font-weight: 600; color: #f0f0f0; line-height: 1.4; }
        #sr-term .sr-article .sr-dek { color: #a8a8a8; margin: 0 0 8px; }
        #sr-term .sr-article > .sr-meta { margin-bottom: 22px; padding-bottom: 14px; border-bottom: 1px dashed #2a2a2a; }
        #sr-term .sr-article .sr-text p { margin: 0 0 1.15em; line-height: 1.75; color: #cfcfcf; }
        #sr-term .sr-article .sr-photo { display: block; margin: 0 0 1.3em; color: #6f6f6f; font-size: 12px; line-height: 1.5; }
        #sr-term .sr-article .sr-photo a { color: #9a9a9a; text-decoration: underline; text-underline-offset: 3px; }
        #sr-term .sr-article h2, #sr-term .sr-article h3 { font: inherit; font-weight: 600; color: #e6e6e6; margin: 1.6em 0 .6em; }
        /* Weight by how NYT weights it: the lead story biggest, stories it gives a big headline or a summary next,
           and the rest a quieter, tighter list */
        #sr-term .sr-row.sr-lead { padding: 4px 1ch 18px; margin-bottom: 10px; border-bottom: 1px dashed #2a2a2a; }
        #sr-term .sr-lead .sr-title { font-size: 20px; line-height: 1.35; font-weight: 600; color: #f4f4f4; }
        #sr-term .sr-lead .sr-summary { font-size: 14px; line-height: 1.6; color: #a8a8a8; margin-top: 6px; }
        #sr-term .sr-lead .sr-meta { margin-top: 4px; }
        #sr-term .sr-row.sr-major { padding-top: 10px; padding-bottom: 10px; }
        #sr-term .sr-major .sr-title { font-size: 15px; line-height: 1.45; font-weight: 600; color: #e6e6e6; }
        #sr-term .sr-major .sr-summary { line-height: 1.55; }
        #sr-term .sr-row.sr-minor { padding-top: 3px; padding-bottom: 3px; }
        #sr-term .sr-minor .sr-title { font-size: 13px; color: #a6a6a6; }
        #sr-term .sr-minor .sr-meta { font-size: 11px; }
        #sr-term .sr-major + .sr-minor { margin-top: 6px; }
        #sr-term .sr-minor + .sr-major { margin-top: 8px; }
        #sr-term .sr-sel.sr-row .sr-title { color: #ffffff; }
        @media (max-width: 600px) {
            #sr-term .sr-lead .sr-title { font-size: 18px; }
            #sr-term .sr-major .sr-title { font-size: 14px; }
        }
        #sr-term .sr-section-head { max-width: 88ch; margin: 22px auto 6px; padding: 0 1ch; color: #6f6f6f; font-size: 12px; letter-spacing: .08em; text-transform: lowercase; }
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
                if (tag === "A" && node.getAttribute("href")) el.href = node.href;
                walk(node, el);
                to.append(el);
            }
        };
        walk(source, out);
        return out;
    }


    const el = (tag, { dataset, ...props } = {}, ...children) => {
        const node = document.createElement(tag);
        Object.assign(node, props);
        Object.assign(node.dataset, dataset || {});
        node.append(...children.filter((c) => c !== null && c !== undefined && c !== ""));
        return node;
    };

    const SECTIONS = [["home", "/"], ["world", "/section/world"], ["u.s.", "/section/us"], ["politics", "/section/politics"],
                      ["business", "/section/business"], ["opinion", "/section/opinion"]];

    function header(prompt) {
        const sorts = el("span", { className: "sr-sorts" });
        for (const [label, href] of SECTIONS) {
            sorts.append(el("a", { href, textContent: label, className: href === path ? "sr-on" : "" }));
        }
        const original = el("button", { type: "button", className: "sr-home sr-reddit", textContent: "open on NYT" });
        original.addEventListener("click", () => root.classList.add("sr-show-reddit"));
        return el("div", { className: "sr-head" }, el("span", { className: "sr-prompt", textContent: prompt }), sorts, original);
    }

    // The section an article's address puts it in: /2026/11/29/us/politics/... -> u.s. / politics, and live
    // coverage says so: /live/2026/12/01/world/... -> live · world
    function sectionOf(href) {
        try {
            const parts = new URL(href).pathname.split("/").filter(Boolean);
            if (parts[0] === "athletic") return "the athletic";
            const year = parts.findIndex((p) => /^\d{4}$/.test(p));
            const dated = year >= 0 && /^\d\d$/.test(parts[year + 1] || "") && /^\d\d$/.test(parts[year + 2] || "");
            const rest = parts.slice(dated ? year + 3 : year + 1, -1)
                .map((p) => p.replace(/^us$/, "u.s.").replace(/^nyregion$/, "n.y."));
            return [parts[0] === "live" ? "live" : "", rest.join(" / ")].filter(Boolean).join(" · ");
        } catch { return ""; }
    }

    // The front page (or a section front): each story once, in the page's order, as a headline with a dim line of
    // its section, summary and reading time
    function buildFront(view) {
        const seen = new Set();
        const rows = [];
        for (const link of document.querySelectorAll("a[href]")) {
            const href = link.href.split(/[?#]/)[0];
            // A story: /2026/11/29/..., live coverage (/live/2026/...), an interactive story (/interactive/2026/...)
            // or The Athletic
            if (!/^https:\/\/www\.nytimes\.com\/(?:(?:live\/|interactive\/)?\d{4}\/|athletic\/\d+\/)/.test(href) || seen.has(href)) continue;
            const headline = link.querySelector("p, h2, h3, h4") || (link.closest("h2, h3, h4") ? link : null);
            const text = (headline?.textContent || "").replace(/\s+/g, " ").trim();
            if (text.length < 12) continue;  // pictures, "534 comments" and other links to the same story
            seen.add(href);
            const story = link.closest("article, li, section") || link.parentElement;
            const summary = story?.querySelector(".summary-class, p[class*='summary']")?.textContent.trim() || "";
            const read = story?.querySelector("[data-ttr]")?.textContent.trim() || "";
            const meta = [sectionOf(href), read].filter(Boolean).join(" · ");
            const row = el("div", { className: "sr-row" },
                el("a", { className: "sr-title", href, textContent: text }),
                summary ? el("span", { className: "sr-summary", textContent: summary }) : "",
                meta ? el("span", { className: "sr-meta", textContent: meta }) : "");
            row.dataset.size = parseFloat(getComputedStyle(headline).fontSize) || 0;
            rows.push(row);
        }
        if (!rows.length) return false;
        // How big NYT sets each headline, against the size most of them are: bigger than that, or with a summary,
        // is a main story; the first story on the page is the lead
        const counts = {};
        rows.forEach((r) => { counts[r.dataset.size] = (counts[r.dataset.size] || 0) + 1; });
        const usual = Number(Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0]);
        rows.forEach((r, i) => r.classList.add(i === 0 ? "sr-lead"
            : Number(r.dataset.size) > usual || r.querySelector(".sr-summary") ? "sr-major" : "sr-minor"));
        rows[0].classList.add("sr-sel");
        rows.forEach((r) => r.addEventListener("mouseenter", () => select(view, r)));
        const label = SECTIONS.find(([, href]) => href === path)?.[0];
        view.append(header(label && label !== "home" ? `> nyt / ${label}` : "> the new york times"),
            el("div", { className: "sr-rows" }, ...rows),
            el("div", { className: "sr-end", textContent: `-- ${rows.length} stories --` }));
        return true;
    }

    // An article: the headline, its summary, a dim line of byline, date and section, then the text as plain
    // paragraphs. Photos become a [photo] link with their caption; ads, asides, embedded widgets and "more from"
    // links inside the text are left out. Only what NYT has put on the page: a cut-off article stays cut off.
    function buildArticle(view) {
        const headline = document.querySelector("h1[data-testid='headline']") || document.querySelector("article h1");
        const body = document.querySelector("section[name='articleBody']");
        if (!headline || !body) return false;
        const out = el("article", { className: "sr-article" });
        out.append(el("h1", { className: "sr-title", textContent: headline.textContent.trim() }));
        const dek = document.querySelector("#article-summary");
        if (dek?.textContent.trim()) out.append(el("p", { className: "sr-dek", textContent: dek.textContent.trim() }));
        const byline = (document.querySelector(".byline-container p, [data-testid='byline'] p")?.textContent || "").replace(/\s+/g, " ").trim();
        const when = document.querySelector("header time[datetime], article time[datetime]");
        const date = when ? new Date(when.getAttribute("datetime")).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
        out.append(el("div", { className: "sr-meta", textContent: [byline, date, sectionOf(window.location.href)].filter(Boolean).join(" · ") }));

        const text = el("div", { className: "sr-text" });
        const lead = headline.closest("header")?.querySelector("figure");
        if (lead) text.append(photo(lead));
        const SKIP = "aside, [data-testid^='Dropzone'], [data-testid*='recirc'], .interactive-content, [data-testid='inline-interactive'], nav, footer, [id^='NYT_'][data-testid='region'] section";
        let paragraphs = 0;
        for (const node of body.querySelectorAll("p, h2, h3, figure, blockquote, ul, ol")) {
            if (node.closest(SKIP)) continue;
            if (node.tagName === "FIGURE") { if (!node.parentElement.closest("figure")) text.append(photo(node)); continue; }
            if (node.closest("figure, figcaption") || node.parentElement.closest("p, blockquote, ul, ol")) continue;
            if (!node.textContent.trim()) continue;
            if (node.tagName === "P") paragraphs += 1;
            const tag = node.tagName.toLowerCase();
            const block = document.createElement(["p", "h2", "h3", "blockquote", "ul", "ol"].includes(tag) ? tag : "p");
            block.append(...srPlainText(node).childNodes);
            text.append(block);
        }
        if (!paragraphs) return false;
        out.append(text);
        view.append(header("> nyt / article"), out, el("div", { className: "sr-end", textContent: "-- end --" }));
        return true;
    }

    // A photo as a line: [photo], linking to the picture, then its caption (with the credit after a dot)
    function photo(figure) {
        const img = figure.querySelector("img");
        const caption = (figure.querySelector("figcaption")?.textContent || img?.alt || "").replace(/\s+/g, " ").trim()
            .replace(/\s*Credit\.{3}\s*/, " · ");
        const line = el("span", { className: "sr-photo" });
        const src = img?.currentSrc || img?.src || "";
        line.append(src && !src.startsWith("data:") ? el("a", { href: src, textContent: "[photo]" }) : "[photo]", caption ? ` ${caption}` : "");
        return line;
    }

    function select(view, row) {
        view.querySelectorAll(".sr-sel").forEach((x) => x.classList.remove("sr-sel"));
        row.classList.add("sr-sel");
    }

    function onKey(event, view) {
        if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
        const rows = [...view.querySelectorAll(".sr-row")];
        if (!rows.length) return;
        const current = view.querySelector(".sr-sel");
        const at = rows.indexOf(current);
        const go = (row) => { if (row) { select(view, row); row.scrollIntoView({ block: "nearest" }); } };
        if (event.key === "j" || event.key === "ArrowDown") go(rows[at + 1]);
        else if (event.key === "k" || event.key === "ArrowUp") go(rows[at - 1]);
        else if (event.key === "Enter" && current) window.location.href = current.querySelector(".sr-title").href;
        else return;
        event.preventDefault();
    }

    let built = false;
    function build() {
        if (built) return;
        const view = el("div", { id: "sr-term", tabIndex: -1 });
        const ok = kind === "front" ? buildFront(view) : buildArticle(view);
        if (!ok) return false;
        built = true;
        const plain = el("button", { id: "sr-plain", type: "button", textContent: "[ plain ]" });
        plain.addEventListener("click", () => root.classList.remove("sr-show-reddit"));
        root.append(view, plain);
        view.focus({ preventScroll: true });
        document.addEventListener("keydown", (event) => {
            if (root.classList.contains("sr-show-reddit") || event.target.closest?.("input, textarea, [contenteditable]")) return;
            onKey(event, view);
        });
        return true;
    }

    // NYT draws much of its page with scripts after it loads, so try when the page is ready and again shortly after
    const attempt = () => { if (!build()) setTimeout(() => build() || root.classList.remove("sr-terminal"), 1500); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attempt);
    else attempt();
})();
