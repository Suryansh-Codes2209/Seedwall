// The site's Latin faces (public/fonts), bundled by wrangler as ArrayBuffers (the Data rule in wrangler.jsonc).
// In directory order, as rasterize.ts gives them to resvg: a missing character comes from the first face that has it.
import serifItalic from "../../../public/fonts/InstrumentSerif-Italic.ttf";
import serif from "../../../public/fonts/InstrumentSerif-Regular.ttf";
import interItalic from "../../../public/fonts/Inter-Italic.ttf";
import inter from "../../../public/fonts/Inter-Regular.ttf";
import monoItalic from "../../../public/fonts/JetBrainsMono-Italic.ttf";
import mono from "../../../public/fonts/JetBrainsMono-Regular.ttf";
import loraItalic from "../../../public/fonts/Lora-Italic.ttf";
import lora from "../../../public/fonts/Lora-Regular.ttf";
import groteskItalic from "../../../public/fonts/SchibstedGrotesk-Italic.ttf";
import grotesk from "../../../public/fonts/SchibstedGrotesk-Regular.ttf";

export const FONTS: ArrayBuffer[] = [serifItalic, serif, interItalic, inter, monoItalic, mono, loraItalic, lora, groteskItalic, grotesk];
