import type { GeneratorGuide } from "./types";

const guide: GeneratorGuide = {
  intro: [
    "Koi looks straight down into a pond. Two fish circle each other in the middle, with lily pads and slow ripples around them, and you can add more fish until it becomes a busy pool.",
    "The pair chasing each other's tails is a familiar motif in East Asian art, often linked with balance. The red and white markings are in the spirit of the kohaku, one of the best known kinds of koi.",
  ],
  howItWorks: [
    "Every fish is grown around a curved spine. The code bends the spine, then wraps the body around it, narrow at the snout, widest behind the head and tapering to the tail. Fins, scales, eyes and whiskers are all placed by how far along the spine they sit, so they follow the body however it turns.",
    "The coloured markings use the same trick. Each is an irregular blob measured along and across the body, which makes it wrap round the fish and stop at its edges. No two fish get the same set.",
    "The first two fish are placed on opposite sides of a circle, facing the same way round. Any others are dropped in at random, keeping clear of the fish already there and of your quote. Lily pads follow, mostly near the left and right edges. A shadow below each fish gives the water some depth.",
  ],
  settings: [
    { name: "Fish", text: "One to twelve. One fish gets the middle to itself, two circle each other, and the rest fill the space around them. If there is no room left you may get fewer than you asked for." },
    { name: "Fish size", text: "Make them smaller when you add more, so there is space for everyone." },
    { name: "Markings", text: "How many patches each fish has. Zero gives plain fish in a single colour." },
    { name: "Ripples and Lily pads", text: "How much is happening on the surface. Set both to zero for fish on plain water." },
  ],
  bestFor: [
    "Two old friends is the default, with the pair in the centre of dark water, and it works equally well on a phone and a desktop. Temple pond and Midnight school are fuller and suit large screens. Washi (light) has the feel of a print on cream paper.",
    "Gold leaf shows one large golden fish on a very dark pond. For a completely even black background on an OLED screen, turn on True black (OLED), which also removes the soft light in the middle of the water.",
  ],
  faq: [
    { q: "Can I get a fish with no markings?", a: "Yes, set Markings to zero. The fins still pick up a little of the marking colour." },
    { q: "Why are there fewer fish than I asked for?", a: "New fish are only placed where they do not crowd the others or cover the quote. Lower Fish size or try another seed to fit more in." },
    { q: "Do the fish change with the seed?", a: "Yes. The seed decides how each fish bends, its markings, which way the pair circles, and where the pads and ripples are." },
  ],
};

export default guide;
