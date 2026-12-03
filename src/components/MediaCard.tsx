import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Cover, Mosaic } from "./Cover";
import { Icon } from "./Icon";

interface Props {
  title: string;
  subtitle?: string;
  artwork?: string | null;
  mosaic?: string[];
  round?: boolean;
  onOpen: () => void;
  onPlay?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  badge?: ReactNode;
}

export function MediaCard({ title, subtitle, artwork, mosaic, round, onOpen, onPlay, onContextMenu, badge }: Props) {
  return (
    <motion.div
      layout="position"
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 400, damping: 30 }}
      className="card-tile group w-full cursor-default"
      onClick={onOpen}
      onContextMenu={onContextMenu}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      tabIndex={0}
      role="button"
      aria-label={title}
    >
      <div className="relative">
        {mosaic && !artwork ? (
          <Mosaic images={mosaic} seed={title} className="aspect-square w-full" />
        ) : (
          <Cover src={artwork} seed={title} className="aspect-square w-full" rounded={round ? "rounded-full" : "rounded-xl"} icon={round ? "user" : "disc"} />
        )}
        <span className={`pointer-events-none absolute inset-0 overflow-hidden ${round ? "rounded-full" : "rounded-xl"}`} aria-hidden>
          <span className="sheen" />
        </span>
        {badge && <div className="absolute left-2 top-2">{badge}</div>}
        {onPlay && (
          <button
            className="orb absolute bottom-2 right-2 flex h-11 w-11 translate-y-2 items-center justify-center text-white opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100"
            aria-label={`Play ${title}`}
            onClick={(e) => {
              e.stopPropagation();
              onPlay();
            }}
          >
            <Icon name="play" size={20} className="ml-0.5 drop-shadow" />
          </button>
        )}
      </div>
      <div className={`mt-2.5 ${round ? "text-center" : ""}`}>
        <div className="truncate text-[13.5px] font-bold">{title}</div>
        {subtitle && <div className="muted mt-0.5 line-clamp-2 text-[12px] leading-snug">{subtitle}</div>}
      </div>
    </motion.div>
  );
}

/** A titled grid section, sized so cards keep a pleasant width at any window size. */
export function Shelf({ title, action, children, min = 168 }: { title: string; action?: ReactNode; children: ReactNode; min?: number }) {
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-end justify-between px-1">
        <h2 className="section-title">{title}</h2>
        {action}
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))` }}>
        {children}
      </div>
    </section>
  );
}

export function EmptyState({ icon, title, body, children }: { icon: string; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="panel mx-auto my-10 flex max-w-lg flex-col items-center px-8 py-10 text-center">
      <div className="orb mb-4 flex h-16 w-16 items-center justify-center text-white">
        <Icon name={icon} size={30} />
      </div>
      <h3 className="section-title mb-2 text-[17px]">{title}</h3>
      <p className="muted mb-5 text-[13px] leading-relaxed">{body}</p>
      {children && <div className="flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
