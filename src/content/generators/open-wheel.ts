import type { GeneratorGuide } from "./types";

const guide: GeneratorGuide = {
  intro: [
    "Open Wheel draws a modern single-seater racing car as clean line work, the way it would look on a design office wall: one view from straight above, one from the side, both to the same scale on a wide screen.",
    "The car is an original, generic design. It has the parts that make this kind of car recognisable, such as the wide front wing, the halo over the cockpit, the narrow waist ahead of the rear tyres and the suspension arms out in the open air, but it is not a copy of any real team's car and it carries no logos, names or numbers.",
  ],
  howItWorks: [
    "The whole car is described in millimetres, with a wheelbase of 3600, a width of 2000 and wheels 720 across, and then scaled to your screen. Because both views share those measurements, the axles, wings and cockpit line up when the top view sits above the side view. The top view is drawn as one half and mirrored across the centre line, so it is always symmetrical.",
    "Parts are layered from back to front. Each panel is filled with a slightly tinted background colour before its outline is drawn, so nearer parts hide the lines behind them as they would on a proper drawing. The strongest lines are panel edges, thinner ones are creases, vents and wheel spokes, and the accent colour picks out the wing flaps, the nose stripe and a ring on each tyre.",
    "The seed changes the details rather than the layout: how high the nose sits, whether the engine cover has a fin, how full the sidepods are, how many flaps the front wing has, and the number of cooling vents and wheel spokes. In the Wind tunnel backdrop, streamlines are bent around the car's outline and ripple a little in the wake. They are drawn for looks and are not an airflow simulation.",
  ],
  settings: [
    { name: "View", text: "Top and side together, or just one. On a phone the top view stands upright with the nose pointing up, and the side view sits underneath." },
    { name: "Size and Tilt", text: "Size scales the car, and large values let it run off the edges. Tilt turns a single view for a more dynamic angle; it does nothing when both views are shown." },
    { name: "Line weight and Body tint", text: "Heavier lines read better from a distance. Body tint sets how much of the line colour shades the bodywork; at zero the car is pure outline." },
    { name: "Backdrop", text: "Plain, a drafting grid, or wind tunnel streamlines. When both views are shown on a tall phone screen, the streamlines are left out so they do not cross the drawing." },
    { name: "Dimensions", text: "Adds dimension lines with the wheelbase, length and width in millimetres." },
  ],
  bestFor: [
    "Desktops suit every preset. Night session is the default, with both views on charcoal, while Works drawing (light) and Blueprint add a grid and dimensions. On a phone, the presets with both views fill the screen best, and Overhead sets one large car at an angle. Racing green and Wind tunnel keep the side view small on a phone and leave plenty of room for icons and widgets.",
    "Overhead already has a pure black background, and the True black (OLED) toggle does the same for any other preset. If you turn on the lock screen safe area, the car is resized to sit below the clock.",
  ],
  faq: [
    { q: "Is this a real car?", a: "No. It is a generic single-seater drawn for Seedwall, with proportions typical of modern open-wheel racing cars. It is not affiliated with any team, series or manufacturer." },
    { q: "What does changing the seed do?", a: "It gives you a slightly different car: nose height, engine cover fin, sidepod shape, front wing flaps, vents and wheel spokes can all change. The overall size and wheelbase stay the same." },
    { q: "Can I use my own colours?", a: "Yes. Set the background, line and accent colours yourself, or pick an editor theme to recolour the drawing in one step." },
    { q: "Why did the car get smaller when I added a quote?", a: "The car is fitted into the largest free band above or below the text so the two never overlap. Move the quote to a corner or make it smaller to give the car more room." },
  ],
};

export default guide;
