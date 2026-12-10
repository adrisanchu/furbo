/**
 * Generates the app icons (PWA manifest, Apple home screen, favicon) from the
 * GoalMark logo. Run after changing the logo or colours:
 *
 *   pnpm exec tsx scripts/generate-icons.tsx
 *
 * Output (committed): public/icons/*.png (incl. the notification badge), src/app/apple-icon.png,
 * src/app/icon.svg and src/app/favicon.ico.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { createElement as h } from "react";
import { ImageResponse } from "next/og";

/** Dark theme tokens (globals.css). */
const BACKGROUND = "#0b0d10";
const PRIMARY = "#2be36b";

/** Two nested goal frames, as in `components/brand.tsx` (viewBox 0 0 26 20). */
function goalMark(width: number, color = PRIMARY) {
  return h(
    "svg",
    { width, height: (width * 20) / 26, viewBox: "0 0 26 20", fill: "none" },
    h("path", { d: "M2 19V2h22v17", stroke: color, strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" }),
    h("path", {
      d: "M6 19V6h14v13",
      stroke: color,
      strokeOpacity: 0.45,
      strokeWidth: 2.2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    }),
  );
}

/**
 * A square icon: the mark centred on the dark background. `markRatio` is the
 * mark's width over the icon's; maskable icons keep it inside the 80% safe zone.
 */
async function png(size: number, { markRatio = 0.62, radius = 0, badge = false } = {}) {
  const image = new ImageResponse(
    h(
      "div",
      {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          // Badges (Android status bar) are white on transparent: the OS tints them.
          background: badge ? "transparent" : BACKGROUND,
          borderRadius: radius,
        },
      },
      goalMark(Math.round(size * markRatio), badge ? "#ffffff" : PRIMARY),
    ),
    { width: size, height: size },
  );
  return Buffer.from(await image.arrayBuffer());
}

/** An .ico holding PNG images (supported by every current browser). */
function ico(images: { size: number; data: Buffer }[]) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, entry);
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    header.writeUInt8(0, entry + 2); // palette
    header.writeUInt8(0, entry + 3); // reserved
    header.writeUInt16LE(1, entry + 4); // colour planes
    header.writeUInt16LE(32, entry + 6); // bits per pixel
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="${BACKGROUND}"/>
  <g transform="translate(3 6)" fill="none" stroke="${PRIMARY}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2 19V2h22v17"/>
    <path d="M6 19V6h14v13" stroke-opacity="0.45"/>
  </g>
</svg>
`;

async function main() {
  await mkdir("public/icons", { recursive: true });
  await writeFile("public/icons/icon-192.png", await png(192));
  await writeFile("public/icons/icon-512.png", await png(512));
  // Maskable: Android crops to circles/squircles, so the mark stays well inside.
  await writeFile("public/icons/maskable-512.png", await png(512, { markRatio: 0.5 }));
  await writeFile("public/icons/badge-96.png", await png(96, { markRatio: 0.8, badge: true }));
  // iOS rounds the corners itself; a full-bleed square looks best.
  await writeFile("src/app/apple-icon.png", await png(180));
  await writeFile("src/app/icon.svg", svg);
  const small = [
    { size: 32, data: await png(32, { markRatio: 0.78, radius: 7 }) },
    { size: 48, data: await png(48, { markRatio: 0.78, radius: 10 }) },
  ];
  await writeFile("src/app/favicon.ico", ico(small));
  console.log("Icons written: public/icons/*, src/app/apple-icon.png, src/app/icon.svg, src/app/favicon.ico");
}

main();
