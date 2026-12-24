import type { GeneratorGuide } from "./types";

const guide: GeneratorGuide = {
  intro: [
    "Papercut is a stack of coloured paper with a hole cut through it. Each sheet is cut a little wider than the one below, so you look down through the layers to a bright sheet at the bottom.",
    "It borrows from layered paper art, where depth comes from nothing but flat colour and the shadow one sheet drops on the next. There are no photos or textures here: every edge is a line the code worked out.",
  ],
  howItWorks: [
    "The code first makes a depth map: a smooth field of numbers that says how far down the cut goes at every point. Canyon makes a winding valley across the screen, Well makes one hole near the middle, and Islands lets noise open several holes at once. Layered noise bends the edges so they look cut by hand.",
    "Each sheet is then the region where the cut has not reached that sheet's depth, traced as a clean outline. Sheets are painted from the bottom up, and before each one is laid down, three darker copies are drawn slightly below and to the right of it. Together they read as a soft shadow. A thin lighter line along each edge suggests the thickness of the paper.",
    "Sheet colours run from the bottom colour, through the middle colour, to the top sheet. If you add a quote, the depth map is pushed up around it, so the top sheet stays whole under the words.",
  ],
  settings: [
    { name: "Cut", text: "Canyon, Well or Islands. This changes the composition more than any other setting." },
    { name: "Sheets", text: "How many layers are stacked, from 3 to 12. Few sheets look bold and graphic; many give a smooth slope of colour." },
    { name: "Opening and Wander", text: "Opening sets how wide the hole is. Wander sets how much the edges twist and curl." },
    { name: "Shadow depth", text: "How far apart the sheets seem to sit. At zero the shadows disappear and you get flat bands of colour." },
    { name: "Sun at the bottom", text: "Puts a pale disc on the lowest sheet, at the deepest part of the cut." },
  ],
  bestFor: [
    "Slot canyon is the default, and on a phone the canyon runs from top to bottom. Reef covers the whole screen, while Letterpress (light) and Forest floor keep one shape in the middle with calm space around it for icons.",
    "Ink well is made for OLED screens, with a pure black top sheet. The True black (OLED) toggle turns the top sheet black in any other preset and keeps the colours further down.",
  ],
  faq: [
    { q: "Is there a real blur in the shadows?", a: "No. Each shadow is three flat, see-through copies of the sheet above, shifted by different amounts, which keeps the picture crisp at any size." },
    { q: "Why does the hole avoid my quote?", a: "The cut is kept away from the text so it always sits on one flat colour. Move the quote to another corner and the shape will change with it." },
    { q: "Can I get the same shape in other colours?", a: "Yes. Keep the seed, the cut settings and the quote as they are, then change the three colours or pick an editor theme." },
  ],
};

export default guide;
