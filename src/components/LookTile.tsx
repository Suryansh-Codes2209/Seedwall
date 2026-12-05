import Link from "next/link";
import type { AnyGenerator } from "@/generators";
import { previewSize } from "@/lib/gallery";
import { posterFor } from "@/lib/galleryData";

/** One look in the home page hang: the sample image, its name underneath, the whole tile a link. */
export function LookTile({ gen, className }: { gen: AnyGenerator; className?: string }) {
  const poster = posterFor(gen.id, gen.presets[0]?.id) ?? posterFor(gen.id);
  const size = poster ? previewSize(poster) : null;
  return (
    <Link className={`look-tile${className ? ` ${className}` : ""}`} href={`/generators/${gen.id}`}>
      <span className="look-art">
        {poster && size && (
          // eslint-disable-next-line @next/next/no-img-element -- a fixed-size preview from /public
          <img src={poster.previewUrl} width={size.width} height={size.height} alt="" loading="lazy" decoding="async" />
        )}
      </span>
      <span className="look-name">{gen.name}</span>
    </Link>
  );
}
