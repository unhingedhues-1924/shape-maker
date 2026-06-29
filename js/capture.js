/**
 * capture.js — UI controller for the Color Capture app.
 *
 * Two input sources feed the same quantizer:
 *   1. Live camera (getUserMedia) — sampled on an interval for a live strip.
 *   2. A still image — uploaded file or a frozen camera frame.
 */
(function () {
    'use strict';

    const els = {
        viewer: document.getElementById('viewer'),
        video: document.getElementById('video'),
        still: document.getElementById('stillImage'),
        canvas: document.getElementById('sampleCanvas'),
        liveStrip: document.getElementById('liveStrip'),
        overlay: document.getElementById('viewerOverlay'),
        overlayText: document.getElementById('overlayText'),
        overlayHint: document.getElementById('overlayHint'),
        cameraBtn: document.getElementById('cameraBtn'),
        captureBtn: document.getElementById('captureBtn'),
        uploadBtn: document.getElementById('uploadBtn'),
        flipBtn: document.getElementById('flipBtn'),
        fileInput: document.getElementById('fileInput'),
        palette: document.getElementById('palette'),
        colorCount: document.getElementById('colorCount'),
        copyAllBtn: document.getElementById('copyAllBtn'),
        exportBtn: document.getElementById('exportBtn'),
        toast: document.getElementById('toast')
    };

    const ctx = els.canvas.getContext('2d', { willReadFrequently: true });

    const state = {
        stream: null,
        facingMode: 'environment',
        liveTimer: null,
        mode: 'idle',          // 'idle' | 'live' | 'still'
        currentPalette: []     // last extracted palette for the still view
    };

    // ---- Camera -----------------------------------------------------------

    async function startCamera() {
        stopCamera();
        showStill(false);
        try {
            state.stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: state.facingMode },
                audio: false
            });
        } catch (err) {
            handleCameraError(err);
            return;
        }
        els.video.srcObject = state.stream;
        els.video.hidden = false;
        els.overlay.hidden = true;
        els.liveStrip.hidden = false;
        els.captureBtn.disabled = false;
        els.flipBtn.hidden = false;
        els.cameraBtn.querySelector('.btn-label').textContent = 'Stop';
        els.cameraBtn.classList.add('active');
        state.mode = 'live';

        // Wait for the first frame so the canvas has real dimensions.
        els.video.onloadedmetadata = function () {
            startLiveSampling();
        };
    }

    function stopCamera() {
        if (state.liveTimer) {
            clearInterval(state.liveTimer);
            state.liveTimer = null;
        }
        if (state.stream) {
            state.stream.getTracks().forEach(function (t) { t.stop(); });
            state.stream = null;
        }
        els.video.hidden = true;
        els.liveStrip.hidden = true;
        els.flipBtn.hidden = true;
        els.captureBtn.disabled = true;
        els.cameraBtn.querySelector('.btn-label').textContent = 'Live Camera';
        els.cameraBtn.classList.remove('active');
        if (state.mode === 'live') state.mode = 'idle';
    }

    function startLiveSampling() {
        if (state.liveTimer) clearInterval(state.liveTimer);
        // ~3 updates/sec keeps it responsive without thrashing the CPU.
        state.liveTimer = setInterval(function () {
            const palette = sampleSource(els.video, els.video.videoWidth, els.video.videoHeight, 4);
            if (palette.length) renderLiveStrip(palette);
        }, 333);
    }

    function handleCameraError(err) {
        let msg = 'Could not access the camera.';
        if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
            msg = 'Camera permission was denied.';
        } else if (err && err.name === 'NotFoundError') {
            msg = 'No camera was found on this device.';
        }
        showOverlay(msg, 'You can still pick an image with the 🖼️ button. Note: live camera needs HTTPS or localhost.');
        state.mode = 'idle';
    }

    // ---- Still image (upload or frozen frame) -----------------------------

    function captureFrame() {
        if (state.mode !== 'live' || !els.video.videoWidth) return;
        const w = els.video.videoWidth;
        const h = els.video.videoHeight;
        els.canvas.width = w;
        els.canvas.height = h;
        ctx.drawImage(els.video, 0, 0, w, h);
        const dataURL = els.canvas.toDataURL('image/png');
        stopCamera();
        loadStillFromSrc(dataURL);
        showToast('Frame captured');
    }

    function loadStillFromSrc(src) {
        els.still.onload = function () {
            showStill(true);
            extractAndRender();
        };
        els.still.src = src;
    }

    function handleFile(file) {
        if (!file || !file.type.startsWith('image/')) {
            showToast('Please choose an image file');
            return;
        }
        stopCamera();
        const reader = new FileReader();
        reader.onload = function (e) { loadStillFromSrc(e.target.result); };
        reader.readAsDataURL(file);
    }

    function showStill(on) {
        els.still.hidden = !on;
        els.overlay.hidden = on;
        state.mode = on ? 'still' : state.mode;
    }

    // ---- Sampling + palette extraction ------------------------------------

    /** Draw a source onto the offscreen canvas (scaled down) and quantize it. */
    function sampleSource(source, srcW, srcH, sampleStep) {
        if (!srcW || !srcH) return [];
        // Downscale to a manageable working size for speed.
        const maxDim = 240;
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const w = Math.max(1, Math.round(srcW * scale));
        const h = Math.max(1, Math.round(srcH * scale));
        els.canvas.width = w;
        els.canvas.height = h;
        ctx.drawImage(source, 0, 0, w, h);
        let imageData;
        try {
            imageData = ctx.getImageData(0, 0, w, h);
        } catch (e) {
            return []; // cross-origin / tainted canvas
        }
        const count = parseInt(els.colorCount.value, 10) || 5;
        return ColorQuantize.quantize(imageData, count, sampleStep || 2);
    }

    function extractAndRender() {
        const palette = sampleSource(els.still, els.still.naturalWidth, els.still.naturalHeight, 2);
        state.currentPalette = palette;
        renderPalette(palette);
        const has = palette.length > 0;
        els.copyAllBtn.disabled = !has;
        els.exportBtn.disabled = !has;
    }

    // ---- Rendering --------------------------------------------------------

    function renderLiveStrip(palette) {
        els.liveStrip.innerHTML = '';
        palette.forEach(function (c) {
            const swatch = document.createElement('button');
            swatch.className = 'live-swatch';
            swatch.style.background = c.hex;
            swatch.title = c.hex + ' — tap to copy';
            swatch.addEventListener('click', function () { copyText(c.hex); });
            els.liveStrip.appendChild(swatch);
        });
    }

    function renderPalette(palette) {
        els.palette.innerHTML = '';
        if (!palette.length) {
            const p = document.createElement('p');
            p.className = 'palette-empty';
            p.textContent = 'Your color palette will appear here.';
            els.palette.appendChild(p);
            return;
        }

        const total = palette.reduce(function (s, c) { return s + c.population; }, 0);

        palette.forEach(function (c) {
            const pct = total ? Math.round((c.population / total) * 100) : 0;
            const lum = ColorQuantize.luminance(c.rgb[0], c.rgb[1], c.rgb[2]);
            const textOnSwatch = lum > 140 ? '#111' : '#fff';

            const card = document.createElement('div');
            card.className = 'swatch-card';

            const chip = document.createElement('button');
            chip.className = 'swatch-chip';
            chip.style.background = c.hex;
            chip.style.color = textOnSwatch;
            chip.innerHTML = '<span class="swatch-pct">' + pct + '%</span>' +
                '<span class="swatch-copy">tap to copy</span>';
            chip.addEventListener('click', function () { copyText(c.hex); });

            const meta = document.createElement('div');
            meta.className = 'swatch-meta';
            meta.innerHTML =
                '<span class="swatch-hex">' + c.hex + '</span>' +
                '<span class="swatch-rgb">rgb(' + c.rgb.join(', ') + ')</span>';

            card.appendChild(chip);
            card.appendChild(meta);
            els.palette.appendChild(card);
        });
    }

    function showOverlay(text, hint) {
        els.overlay.hidden = false;
        els.overlayText.textContent = text;
        els.overlayHint.textContent = hint || '';
        els.still.hidden = true;
        els.video.hidden = true;
    }

    // ---- Export / clipboard ----------------------------------------------

    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(
                function () { showToast('Copied ' + text); },
                function () { fallbackCopy(text); }
            );
        } else {
            fallbackCopy(text);
        }
    }

    function fallbackCopy(text) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); showToast('Copied ' + text); }
        catch (e) { showToast('Copy failed'); }
        document.body.removeChild(ta);
    }

    function copyAll() {
        if (!state.currentPalette.length) return;
        copyText(state.currentPalette.map(function (c) { return c.hex; }).join('\n'));
    }

    /** Export the palette as a downloadable JSON file. */
    function exportPalette() {
        if (!state.currentPalette.length) return;
        const payload = {
            name: 'Color Capture palette',
            created: new Date().toISOString(),
            colors: state.currentPalette.map(function (c) {
                return { hex: c.hex, rgb: c.rgb };
            })
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'palette-' + Date.now() + '.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('Palette exported');
    }

    // ---- Toast ------------------------------------------------------------

    let toastTimer = null;
    function showToast(msg) {
        els.toast.textContent = msg;
        els.toast.hidden = false;
        els.toast.classList.add('show');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            els.toast.classList.remove('show');
            setTimeout(function () { els.toast.hidden = true; }, 250);
        }, 1600);
    }

    // ---- Wiring -----------------------------------------------------------

    els.cameraBtn.addEventListener('click', function () {
        if (state.mode === 'live') stopCamera();
        else startCamera();
    });
    els.captureBtn.addEventListener('click', captureFrame);
    els.uploadBtn.addEventListener('click', function () { els.fileInput.click(); });
    els.fileInput.addEventListener('change', function (e) {
        if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
        e.target.value = '';
    });
    els.flipBtn.addEventListener('click', function () {
        state.facingMode = state.facingMode === 'environment' ? 'user' : 'environment';
        startCamera();
    });
    els.colorCount.addEventListener('change', function () {
        if (state.mode === 'still') extractAndRender();
    });
    els.copyAllBtn.addEventListener('click', copyAll);
    els.exportBtn.addEventListener('click', exportPalette);

    // Graceful note if the browser lacks camera support.
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        els.cameraBtn.disabled = true;
        els.overlayHint.textContent = 'Live camera is not supported here — choose an image instead.';
    }
})();
