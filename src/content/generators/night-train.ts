import type { GeneratorGuide } from "./types";

const guide: GeneratorGuide = {
  intro: [
    "Night Train is a small scene: a steam train with its windows lit crosses a stone viaduct in front of an enormous moon, with still water underneath.",
    "It is about scale. The train is tiny next to the moon and the bridge, but its warm windows are the first thing you notice. The scene is invented and is not based on a particular bridge or railway.",
  ],
  howItWorks: [
    "The picture is built from back to front in flat shapes: a sky that fades towards the horizon, stars, the moon with three faint halos, three ridges of hills, the smoke, the viaduct and finally the train. The hills come from layered noise, and each nearer ridge is darker than the one behind it.",
    "The viaduct is a solid wall with round arches cut out, which is why the hills show through it. The train is drawn from simple parts, and its windows are placed one by one. A few are left dark at random, as if someone has gone to sleep.",
    "In the water, the moon becomes a column of broken horizontal bars that narrows and fades towards you. Lit windows leave short streaks just below the bridge, except where the moon's reflection would drown them out.",
  ],
  settings: [
    { name: "Moon size", text: "From a small distant disc to one that fills most of the sky. It shrinks by itself if a quote or the lock screen clock needs the room." },
    { name: "Carriages", text: "One to twelve. A long train runs off the left edge of a phone screen." },
    { name: "Across the bridge", text: "Where the engine is, from the left side to the right edge." },
    { name: "Smoke", text: "How long and thick the trail behind the engine is. Zero turns it off." },
    { name: "Stars", text: "How many stars are in the sky. They never appear in front of the moon." },
  ],
  bestFor: [
    "On a phone the upper half is open sky, which leaves the clock and widgets easy to read, and the train sits below the middle. On a desktop the bridge spans the full width. Last service is the default night, Harvest moon is a deep orange dusk, Winter line is cold green, and First light (light) is a pale morning.",
    "Blackout is the darkest preset, with a black sky and only the moon and windows lit. The True black (OLED) toggle makes the sky colour, the land and the bridge black in any preset, while the horizon keeps some of its colour.",
  ],
  faq: [
    { q: "Why are some windows dark?", a: "About one in seven is left unlit at random. Change the seed to get a different pattern, along with new hills, stars and moon markings." },
    { q: "Can I take the train off the bridge?", a: "Not completely. With one carriage and Across the bridge at its lowest, it is a small detail on the left." },
    { q: "Does the moon show the real phase?", a: "No. It is always full, and its markings are random rather than a map of the real Moon." },
  ],
};

export default guide;
