/**
 * quantize.js — Median-cut color quantization.
 *
 * Reduces an image's pixels to a small set of representative colors,
 * the same family of algorithm Adobe Capture-style tools use to surface
 * a "prominent" palette. Pure, dependency-free, and exposed on `window`.
 */
(function (global) {
    'use strict';

    /**
     * A box is an axis-aligned bounding region in RGB space holding a slice
     * of the pixel list. Median-cut repeatedly splits the box with the
     * largest color range along its longest channel.
     */
    function makeBox(pixels) {
        let rMin = 255, gMin = 255, bMin = 255;
        let rMax = 0, gMax = 0, bMax = 0;
        for (let i = 0; i < pixels.length; i++) {
            const p = pixels[i];
            if (p[0] < rMin) rMin = p[0];
            if (p[0] > rMax) rMax = p[0];
            if (p[1] < gMin) gMin = p[1];
            if (p[1] > gMax) gMax = p[1];
            if (p[2] < bMin) bMin = p[2];
            if (p[2] > bMax) bMax = p[2];
        }
        return {
            pixels: pixels,
            r: [rMin, rMax],
            g: [gMin, gMax],
            b: [bMin, bMax],
            // Volume-weighted priority so big, varied regions split first.
            range: Math.max(rMax - rMin, gMax - gMin, bMax - bMin)
        };
    }

    function longestChannel(box) {
        const rRange = box.r[1] - box.r[0];
        const gRange = box.g[1] - box.g[0];
        const bRange = box.b[1] - box.b[0];
        if (rRange >= gRange && rRange >= bRange) return 0;
        if (gRange >= rRange && gRange >= bRange) return 1;
        return 2;
    }

    function splitBox(box) {
        const channel = longestChannel(box);
        const sorted = box.pixels.slice().sort((a, b) => a[channel] - b[channel]);
        const mid = Math.floor(sorted.length / 2);
        const left = sorted.slice(0, mid);
        const right = sorted.slice(mid);
        if (left.length === 0 || right.length === 0) return null;
        return [makeBox(left), makeBox(right)];
    }

    function averageColor(box) {
        let r = 0, g = 0, b = 0;
        const n = box.pixels.length;
        for (let i = 0; i < n; i++) {
            r += box.pixels[i][0];
            g += box.pixels[i][1];
            b += box.pixels[i][2];
        }
        return {
            rgb: [Math.round(r / n), Math.round(g / n), Math.round(b / n)],
            population: n
        };
    }

    /**
     * Collect pixels from ImageData, skipping transparent and (optionally)
     * near-white/near-black pixels which tend to be backgrounds rather than
     * the colors a user cares about. `sample` thins out huge images for speed.
     */
    function collectPixels(imageData, sample) {
        const data = imageData.data;
        const step = Math.max(1, Math.floor(sample || 1)) * 4;
        const pixels = [];
        for (let i = 0; i < data.length; i += step) {
            const a = data[i + 3];
            if (a < 125) continue;
            pixels.push([data[i], data[i + 1], data[i + 2]]);
        }
        return pixels;
    }

    /**
     * Extract `count` dominant colors from ImageData.
     * Returns an array of { rgb:[r,g,b], hex, population } sorted by
     * population (most prominent first).
     */
    function quantize(imageData, count, sampleStep) {
        count = Math.max(1, count || 5);
        let pixels = collectPixels(imageData, sampleStep || 4);
        if (pixels.length === 0) return [];

        let boxes = [makeBox(pixels)];

        // Split the highest-range box until we have `count` boxes.
        while (boxes.length < count) {
            boxes.sort((a, b) => b.range - a.range);
            const target = boxes.shift();
            const split = splitBox(target);
            if (!split) {
                boxes.push(target);
                break;
            }
            boxes.push(split[0], split[1]);
        }

        const colors = boxes.map(averageColor);
        colors.sort((a, b) => b.population - a.population);
        return colors.map(function (c) {
            return {
                rgb: c.rgb,
                hex: rgbToHex(c.rgb[0], c.rgb[1], c.rgb[2]),
                population: c.population
            };
        });
    }

    function rgbToHex(r, g, b) {
        return '#' + [r, g, b].map(function (v) {
            return v.toString(16).padStart(2, '0');
        }).join('').toUpperCase();
    }

    /** Perceived luminance (0-255) — used to pick readable label text. */
    function luminance(r, g, b) {
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    global.ColorQuantize = {
        quantize: quantize,
        rgbToHex: rgbToHex,
        luminance: luminance
    };
})(window);
