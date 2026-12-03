import { useEffect, useState } from "react";
import { fileUrl } from "@/lib/media";
import { Icon } from "./Icon";

function hue(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return 180 + (Math.abs(h) % 40); // stay in the blue family
}

/** Album art with a generated glossy placeholder, so artwork is never "broken". */
export function Cover({
  src, seed = "", size, className = "", rounded = "rounded-xl", icon = "disc", alt = "",
}: { src?: string | null; seed?: string; size?: number; className?: string; rounded?: string; icon?: string; alt?: string }) {
  const url = fileUrl(src);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const style = size ? { width: size, height: size } : undefined;
  const h = hue(seed);
  return (
    <div
      className={`relative shrink-0 overflow-hidden ${rounded} ${className}`}
      style={{
        ...style,
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,.55), 0 6px 14px -8px rgb(var(--navy) / .55)",
      }}
    >
      {url && !failed ? (
        <img src={url} alt={alt} draggable={false} loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center"
          style={{
            background: `radial-gradient(circle at 30% 25%, #fff 0, hsl(${h} 80% 88%) 30%, hsl(${h} 62% 62%) 75%, hsl(${h + 8} 45% 35%) 100%)`,
            color: "rgba(255,255,255,.9)",
          }}
        >
          <Icon name={icon} size={size ? Math.max(16, size * 0.38) : 40} />
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2" style={{ background: "linear-gradient(180deg, rgba(255,255,255,.28), transparent)" }} />
    </div>
  );
}

/** 2×2 artwork mosaic for playlists without a custom image. */
export function Mosaic({ images, seed, size, className = "", rounded = "rounded-xl" }: { images: string[]; seed: string; size?: number; className?: string; rounded?: string }) {
  if (images.length < 4) return <Cover src={images[0]} seed={seed} size={size} className={className} rounded={rounded} icon="playlist" />;
  return (
    <div className={`relative grid shrink-0 grid-cols-2 overflow-hidden ${rounded} ${className}`} style={size ? { width: size, height: size } : undefined}>
      {images.slice(0, 4).map((img) => (
        <Cover key={img} src={img} seed={seed} rounded="rounded-none" className="h-full w-full" />
      ))}
    </div>
  );
}
