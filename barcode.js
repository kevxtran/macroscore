/* Reads product barcodes (EAN, UPC) from the camera or a photo, on the device. Uses ZXing, loaded on first use. */
(function () {
  'use strict';
  let lib, stream = null, run = 0;
  const load = () => lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'zxing.js'; s.onload = () => ok(window.ZXing); s.onerror = () => { lib = null; s.remove(); no(new Error('decoder')); }; document.head.append(s); });
  /* GS1 check digit */
  const valid = c => /^(\d{8}|\d{12,14})$/.test(c) && [...c].reverse().reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
  const same = (a, b) => !!a && !!b && String(a).replace(/^0+/, '') === String(b).replace(/^0+/, '');
  function decode(Z, canvas, hard, qr) {
    const F = Z.BarcodeFormat, hints = new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, qr ? [F.QR_CODE] : [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E]]]); if (hard) hints.set(Z.DecodeHintType.TRY_HARDER, true);
    try { const r = new Z.MultiFormatReader(); r.setHints(hints); return r.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)))).getText(); } catch { return null; }
  }
  const paint = (src, sx, sy, sw, sh, max, turn) => { const k = Math.min(1, max / Math.max(sw, sh)), c = document.createElement('canvas'), w = Math.round(sw * k), h = Math.round(sh * k); c.width = turn ? h : w; c.height = turn ? w : h; const x = c.getContext('2d', { willReadFrequently: true }); if (turn) { x.translate(h, 0); x.rotate(Math.PI / 2); } x.drawImage(src, sx, sy, sw, sh, 0, 0, w, h); return c; };
  /* A dense QR code can fail at one size or tilt and read at another, so every try uses a different pair. */
  const SIZES = [1000, 800, 640, 900], TILTS = [0, 8, -8, 16, -16];
  function tryQr(Z, src, w, h, n) { const s = Math.round(Math.min(Math.max(w, h), SIZES[n % SIZES.length])), k = s / Math.max(w, h), c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#888'; x.fillRect(0, 0, s, s); x.translate(s / 2, s / 2); x.rotate(TILTS[n % TILTS.length] * Math.PI / 180); x.drawImage(src, -w * k / 2, -h * k / 2, w * k, h * k); return decode(Z, c, false, true); }
  const square = (v, w, h) => { const q = Math.min(w, h); return paint(v, (w - q) / 2, (h - q) / 2, q, q, 1080); };
  function stop() { run++; stream?.getTracks().forEach(t => t.stop()); stream = null; }
  /* Resolves with a code, or null once stopped. Rejects when the camera cannot start. */
  async function live(video, recipe) {
    stop(); const me = run;
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('No camera', 'NotFoundError');
    const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    if (me !== run || !video.isConnected) { got.getTracks().forEach(t => t.stop()); return null; }
    stream = got; video.srcObject = got; await video.play().catch(() => { });
    const Z = await load(); let seen = null, turn = 0;
    while (me === run) {
      const w = video.videoWidth, h = video.videoHeight;
      if (w && h && recipe) { const t = tryQr(Z, square(video, w, h), Math.min(w, h), Math.min(w, h), turn++); if (me === run && recipe(t)) { stop(); return t; } }
      if (w && h) { const c = decode(Z, paint(video, w * .05, h * .25, w * .9, h * .5, 1100)); if (c && c === seen) { stop(); return c; } if (c) seen = c; } // two equal reads avoid misreads
      await new Promise(r => setTimeout(r, 90));
    }
    return null;
  }
  async function photo(file, recipe) {
    const Z = await load(), b = await createImageBitmap(file);
    if (recipe) for (let n = 0; n < 20; n++) { const t = tryQr(Z, b, b.width, b.height, n); if (recipe(t)) return t; }
    for (const max of [1200, 2000, 700]) for (const turn of [false, true]) { const c = decode(Z, paint(b, 0, 0, b.width, b.height, max, turn), true); if (c) return c; }
    return null;
  }
  window.Barcode = { load, live, photo, stop, valid, same };
})();
