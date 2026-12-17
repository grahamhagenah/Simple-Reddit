// ==UserScript==
// @name         DuckDuckGo, clean
// @namespace    http://tampermonkey.net/
// @version      1.0
// @updateURL    https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/duckduckgo-clean.user.js
// @downloadURL  https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/duckduckgo-clean.user.js
// @description  DuckDuckGo's results in a cleaner, classic search-page style: Arial throughout, plain blue titles, a quiet site-and-address line, gray snippets, more room between results, and no AI answer, Duck.ai or feedback prompts
// @match        https://duckduckgo.com/*
// @match        https://*.duckduckgo.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
    "use strict";

    // DuckDuckGo's class names are scrambled and change with each release, so everything here goes by the
    // names it gives its parts for testing (data-testid), its layout markers (data-layout), tags and links.
    const style = document.createElement("style");
    style.id = "ddg-clean";
    style.textContent = `
        :root {
            --dc-text: #202124;
            --dc-snippet: #4d5156;
            --dc-dim: #70757a;
            --dc-link: #1a0dab;
            --dc-visited: #681da8;
            --dc-rule: #ebebeb;
        }
        html.dc-dark {
            --dc-text: #e8eaed;
            --dc-snippet: #bdc1c6;
            --dc-dim: #9aa0a6;
            --dc-link: #99c3ff;
            --dc-visited: #c58af9;
            --dc-rule: #3c4043;
        }

        /* One plain typeface everywhere, in place of DuckDuckGo's own */
        html, body, input, button, select, textarea, body * {
            font-family: Arial, "Helvetica Neue", Helvetica, sans-serif !important;
            letter-spacing: normal !important;
        }
        body { -webkit-font-smoothing: antialiased; }
        input[name="q"] { font-size: 16px !important; }
        /* The All / Images / Videos tabs in regular weight */
        [data-testid="duckbar"] :is(a, button, span) { font-weight: 400 !important; }

        /* Each result: site, address, title, snippet; no card or hover box, more room between */
        article[data-testid="result"] {
            font-size: 14px !important;
            line-height: 1.58 !important;
            color: var(--dc-snippet) !important;
            background: none !important;
            box-shadow: none !important;
            border: 0 !important;
        }
        article[data-testid="result"] :is(div, span, p) { color: inherit; }
        li[data-layout="organic"] { margin-bottom: 26px !important; }

        /* The site's name, then its address in small gray */
        div:has(> [data-testid="result-extras-url-link"]) > p {
            font-size: 14px !important;
            line-height: 20px !important;
            color: var(--dc-text) !important;
        }
        [data-testid="result-extras-url-link"],
        [data-testid="result-extras-url-link"] :is(p, span) {
            font-size: 12px !important;
            line-height: 18px !important;
            color: var(--dc-snippet) !important;
            text-decoration: none !important;
        }

        /* The title: plain blue, regular weight, underlined only on hover */
        h2:has(> [data-testid="result-title-a"]) {
            margin: 6px 0 3px !important;
            font-size: 20px !important;
            line-height: 1.3 !important;
            font-weight: 400 !important;
        }
        [data-testid="result-title-a"], [data-testid="result-title-a"] span {
            font-size: 20px !important;
            line-height: 1.3 !important;
            font-weight: 400 !important;
            color: var(--dc-link) !important;
            text-decoration: none !important;
        }
        [data-testid="result-title-a"]:visited, [data-testid="result-title-a"]:visited span { color: var(--dc-visited) !important; }
        [data-testid="result-title-a"]:hover span { text-decoration: underline !important; }

        /* The snippet: gray, the words searched for in bold, a date in front dimmer */
        article[data-testid="result"] b { font-weight: 700; color: var(--dc-snippet) !important; }
        article[data-testid="result"] ul a :is(h3) {
            font-size: 17px !important;
            font-weight: 400 !important;
            color: var(--dc-link) !important;
        }
        article[data-testid="result"] ul a p { color: var(--dc-snippet) !important; }

        /* Gone: the AI answer and its toggle, Duck.ai, feedback prompts, the privacy reminder, ads and
           DuckDuckGo's own promotions (its browser, its app) */
        li:has([data-testid="duckassist-answer-content"]),
        [data-testid="ask"],
        [data-testid="duckbar"] li:has(a[href*="ia=chat"]),
        [data-testid="duckbar"] li:has(a[href*="assist="]),
        [data-testid="feedback-prompt"],
        [data-testid="floating-feedback-prompt"],
        [data-testid="privacy-reminder"],
        li[data-layout="ad"], li[data-layout="ads"],
        [data-testid*="promo"] {
            display: none !important;
        }
    `;

    const put = () => {
        const root = document.head || document.documentElement;
        if (!root) return false;
        if (!style.isConnected) root.append(style);
        return true;
    };
    if (!put()) document.addEventListener("readystatechange", put, { once: true });

    // Dark colors when DuckDuckGo is drawing itself dark (its own theme setting, or following the system's)
    function checkTheme() {
        if (!document.body) return;
        const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g)?.map(Number) || [255, 255, 255];
        const transparent = rgb.length === 4 && rgb[3] === 0;
        const light = transparent || (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) > 128;
        document.documentElement.classList.toggle("dc-dark", !light);
        put();
    }
    const watch = () => {
        checkTheme();
        new MutationObserver(checkTheme).observe(document.body, { attributes: true, attributeFilter: ["class", "style"] });
        new MutationObserver(checkTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    };
    if (document.body) watch();
    else document.addEventListener("DOMContentLoaded", watch, { once: true });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", checkTheme);
})();
