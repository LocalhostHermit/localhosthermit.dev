// Renders static/og.png from og.html, assets/images/og-post.png (the background of each post's
// generated preview image) from og-post.html, and the still favicons from the first frame of
// party-wizard.gif, with headless Chrome. static/favicon.gif is party-wizard.gif itself.
//   node design/render.cjs <path to playwright-core> <chrome executable>
// Writes static/og.png (1200x630), static/favicon.ico (16, 32, 48),
// static/apple-touch-icon.png (180, the wizard at its original 128px on white) and
// static/wizard-still.png (128, transparent: the header shows it when motion is reduced).
const fs = require("fs");
const path = require("path");
const { chromium } = require(process.argv[2]);
const here = __dirname, out = (f) => path.join(here, "..", "static", f);
const FRAME = 0; // the red robe: the frame Chrome, Edge and Safari show for the GIF tab icon

(async () => {
  const b = await chromium.launch({ executablePath: process.argv[3] });

  const og = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await og.goto("file://" + path.join(here, "og.html"));
  await og.evaluate(() => document.fonts.ready);
  await og.screenshot({ path: out("og.png") });
  await og.goto("file://" + path.join(here, "og-post.html"));
  await og.evaluate(() => document.fonts.ready);
  await og.screenshot({ path: path.join(here, "..", "assets", "images", "og-post.png") });

  // Decode one GIF frame with Chrome's ImageDecoder and draw it at each size on a canvas.
  const gif = fs.readFileSync(path.join(here, "party-wizard.gif")).toString("base64");
  const p = await b.newPage();
  await p.goto("file://" + path.join(here, "og.html")); // ImageDecoder needs a secure page, which about:blank isn't
  const pngs = await p.evaluate(async ({ gif, frame }) => {
    const bytes = Uint8Array.from(atob(gif), (c) => c.charCodeAt(0));
    const { image } = await new ImageDecoder({ data: bytes, type: "image/gif" }).decode({ frameIndex: frame });
    const draw = (size, inner, background) => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const g = c.getContext("2d");
      if (background) { g.fillStyle = background; g.fillRect(0, 0, size, size); }
      g.imageSmoothingQuality = "high";
      const at = (size - inner) / 2;
      g.drawImage(image, at, at, inner, inner);
      return c.toDataURL("image/png").split(",")[1];
    };
    return { 16: draw(16, 16), 32: draw(32, 32), 48: draw(48, 48), 128: draw(128, 128), 180: draw(180, 128, "#ffffff") };
  }, { gif, frame: FRAME });
  const png = (s) => Buffer.from(pngs[s], "base64");
  fs.writeFileSync(out("apple-touch-icon.png"), png(180));
  fs.writeFileSync(out("wizard-still.png"), png(128));

  // favicon.ico: an ICO header and directory, followed by the 16, 32 and 48px PNGs as they are.
  const sizes = [16, 32, 48], head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((s, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(s, e); head.writeUInt8(s, e + 1); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(png(s).length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += png(s).length;
  });
  fs.writeFileSync(out("favicon.ico"), Buffer.concat([head, ...sizes.map(png)]));

  await b.close();
})();
