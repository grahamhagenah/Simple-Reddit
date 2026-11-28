// ==UserScript==
// @name         LessWrong Dark
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  A dark mode for LessWrong that keeps photos and diagrams in their real colors
// @match        https://www.lesswrong.com/*
// @match        https://lesswrong.com/*
// @updateURL    https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/lesswrong-dark.user.js
// @downloadURL  https://raw.githubusercontent.com/grahamhagenah/simple-reddit/main/lesswrong-dark.user.js
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
    "use strict";

    // How dark the background gets: 1 = pure black, 0.9 = soft charcoal
    const DARKNESS = 0.92;

    // Flip the whole page's colors (white → charcoal, black text → light text),
    // rotating hues back so links and highlights keep roughly their own color.
    // Then flip pictures and video a second time so they look normal.
    const style = document.createElement("style");
    style.textContent = `
        html.lw-dark {
            background-color: #fff !important;
            filter: invert(${DARKNESS}) hue-rotate(180deg);
        }

        html.lw-dark img,
        html.lw-dark picture,
        html.lw-dark video,
        html.lw-dark iframe,
        html.lw-dark canvas,
        html.lw-dark [style*="background-image"] {
            filter: invert(1) hue-rotate(180deg);
        }

        /* Pictures inside an already flipped-back picture element stay as they are */
        html.lw-dark picture img {
            filter: none;
        }

        /* Softer text selection */
        html.lw-dark ::selection {
            background: #bcd7ff;
        }
    `;
    document.documentElement.appendChild(style);

    // Turn it on right away so there's no white flash while the page loads
    document.documentElement.classList.add("lw-dark");

    // If LessWrong's own dark theme is already on, step aside so it isn't flipped back to light
    function isNativelyDark() {
        const bg = getComputedStyle(document.body).backgroundColor;
        const rgb = bg.match(/\d+(\.\d+)?/g);
        if (!rgb || rgb.length < 3) return false;
        if (rgb.length === 4 && Number(rgb[3]) === 0) return false; // transparent
        const [r, g, b] = rgb.map(Number);
        const brightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return brightness < 0.4;
    }

    document.addEventListener("DOMContentLoaded", () => {
        if (isNativelyDark()) {
            document.documentElement.classList.remove("lw-dark");
        }
    });
})();
