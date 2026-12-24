import type { GeneratorGuide } from "./types";

const guide: GeneratorGuide = {
  intro: [
    "Medusa is a single jellyfish hanging in deep water, lit from within, with a few others fading into the distance. In several languages the everyday word for a jellyfish is medusa, after the figure with snakes for hair.",
    "The look is loosely based on the moon jelly, which has four pale rings visible through its bell. The colours and the long tentacles are artistic licence.",
  ],
  howItWorks: [
    "The bell is built like a wireframe dome. Fifteen ribs run from the crown to the rim, three bands cross them, and the front of the rim dips lower than the sides so the dome looks round. The rim itself is a row of small scallops.",
    "Tentacles start along the rim and hang down. Each is a smooth curve with its own length and sway, and all of them lean with the same current, more so towards the tips, where they fade out. The four frilled arms in the middle are ribbons whose two edges ripple at different rates, so they look soft.",
    "The glow is a pair of simple gradients, one inside the bell and one around it. The seed picks the direction of the current, the shape of every tentacle, and where the distant jellyfish and plankton sit.",
  ],
  settings: [
    { name: "Pulse", text: "Jellyfish swim by squeezing. Low values give a wide, relaxed bell; high values give a tall, narrow one." },
    { name: "Tentacles and Tentacle length", text: "How many there are and how far they trail. Every fifth one is drawn in the glow colour." },
    { name: "Current", text: "How strongly the water pulls everything to one side. At zero the jellyfish hangs straight down." },
    { name: "Others in the distance", text: "Adds up to eight smaller, fainter jellyfish at the sides." },
  ],
  bestFor: [
    "The long tentacles suit a tall phone screen especially well. On a desktop, the space on both sides of the bell stays quiet enough for icons and windows. Midwater is the default blue, Lantern is warm orange on plum, Lagoon is brighter and busier, and Specimen (light) looks like a plate from an old natural history book.",
    "Ghost (OLED) uses a pure black background with one large jellyfish. The True black (OLED) toggle does the same for the water in any preset.",
  ],
  faq: [
    { q: "Is this a real species?", a: "Not exactly. The four rings come from the moon jelly, but the long tentacles and frilled arms are closer to other kinds. It is a drawing, not an identification guide." },
    { q: "Can I have only the one jellyfish?", a: "Yes. Set Others in the distance to zero, and set Plankton to zero too if you want completely empty water." },
    { q: "Does it move?", a: "No, this look is a still image. Try different values of Pulse and Current to catch it at another moment." },
  ],
};

export default guide;
