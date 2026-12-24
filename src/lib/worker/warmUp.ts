import type { PigmentApi } from "pigment-render/internal";
import { planSvg, registerFontWith, renderSvgCommandsStrip } from "pigment-render/svg";

/** A bit of everything the listed looks draw. WASM functions compile on first call, so this pays for that at startup. */
const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="64" viewBox="0 0 320 64">
<defs>
<linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#123"/><stop offset="1" stop-color="#fed" stop-opacity=".5"/></linearGradient>
<radialGradient id="r" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#456"/></pattern>
<clipPath id="c"><rect x="8" y="8" width="200" height="40" rx="6"/></clipPath>
</defs>
<rect width="320" height="64" fill="url(#l)"/><rect width="320" height="64" fill="url(#p)" opacity=".6"/>
<g clip-path="url(#c)" opacity=".8"><circle cx="60" cy="30" r="20" fill="url(#r)"/><path d="M0 40C40 0 80 60 120 20S200 50 240 10" fill="none" stroke="#0af" stroke-width="3" stroke-linecap="round" stroke-dasharray="9 4"/></g>
<path d="M10.5 10L90 50L160 12.5Z" fill="#c33" stroke="#fff" stroke-width=".6"/><g transform="rotate(8 200 30)"><polygon points="200,10 230,20 215,50" fill="#3c3"/><rect x="240" y="20" width="30" height="20" rx="4" fill="#33c" stroke="#fff"/></g>
<text x="10" y="50" font-family="Inter" font-size="14" fill="#fff">Seedwall 0123</text><text x="310" y="30" text-anchor="end" font-family="JetBrains Mono" font-size="11" letter-spacing="1" fill="#fff">git log -&gt; main</text><text x="160" y="30" text-anchor="middle" font-family="Instrument Serif" font-style="italic" font-size="18" fill="#fff">Office</text>
</svg>`;

/** Registers the fonts and renders the sample once. */
export function warmUp(api: PigmentApi, fonts: ArrayBuffer[]): void {
  for (const f of fonts) registerFontWith(api, new Uint8Array(f));
  const plan = planSvg(api, SAMPLE, { quality: "turbo", maxStrips: 2 });
  renderSvgCommandsStrip(api, plan.commands, { quality: "turbo", encode: "small", rows: [32, 64] });
}
