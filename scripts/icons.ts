/**
 * The browser and home-screen icons, rendered from src/app/icon.svg.
 *   npm run icons   → src/app/favicon.ico (16, 32 and 48 px PNGs in one ICO)
 *                     src/app/apple-icon.png (180 px, opaque: iOS rounds the corners itself)
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const svg = readFileSync("src/app/icon.svg", "utf8");
const TILE = "#2a63f6";

const png = (src: string, px: number): Promise<Buffer> =>
  sharp(Buffer.from(src), { density: (72 * px) / 32 }).resize(px, px).png({ compressionLevel: 9 }).toBuffer();

/** A minimal ICO container: a 6-byte header, one 16-byte entry per image, then the PNGs as they are. */
function ico(images: { px: number; data: Buffer }[]): Buffer {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); // reserved
  head.writeUInt16LE(1, 2); // type: icon
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ px, data }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(px >= 256 ? 0 : px, e); // width (0 means 256)
    head.writeUInt8(px >= 256 ? 0 : px, e + 1); // height
    head.writeUInt8(0, e + 2); // palette size
    head.writeUInt8(0, e + 3); // reserved
    head.writeUInt16LE(1, e + 4); // colour planes
    head.writeUInt16LE(32, e + 6); // bits per pixel
    head.writeUInt32LE(data.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}

const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(async (px) => ({ px, data: await png(svg, px) })));
writeFileSync("src/app/favicon.ico", ico(images));
console.log("✓ src/app/favicon.ico", sizes.join(", "), "px");

// Apple touch icon: the tile runs to the edges and the background is flattened, so it has no alpha.
const fullBleed = svg.replace(/<rect [^>]*\/>/, `<rect width="32" height="32" fill="${TILE}"/>`);
if (fullBleed === svg) throw new Error("icon.svg has no tile <rect> to extend");
const apple = await sharp(await png(fullBleed, 180)).flatten({ background: TILE }).removeAlpha().png({ compressionLevel: 9 }).toBuffer();
writeFileSync("src/app/apple-icon.png", apple);
console.log("✓ src/app/apple-icon.png 180 px, opaque");
