import { motion } from "framer-motion";
import type { ReactNode } from "react";

interface Props {
  kicker: string;
  title: string;
  art?: ReactNode;
  meta?: ReactNode;
  description?: string | null;
  actions?: ReactNode;
}

/** The glossy hero band at the top of album, playlist and artist pages. */
export function PageHeader({ kicker, title, art, meta, description, actions }: Props) {
  return (
    <motion.header
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="panel mb-5 overflow-hidden p-5"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{ background: "radial-gradient(600px 220px at 85% -20%, rgb(var(--sky) / .55), transparent 70%)" }}
      />
      <div className="relative flex items-end gap-6">
        {art && <div className="shrink-0">{art}</div>}
        <div className="min-w-0 flex-1 pb-1">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.25em] text-ocean">{kicker}</div>
          <h1 className="font-brand mb-2 line-clamp-2 text-[34px] font-bold leading-tight tracking-wide" title={title}>
            {title}
          </h1>
          {description && <p className="muted mb-2 line-clamp-2 text-[13px]">{description}</p>}
          {meta && <div className="muted text-[12.5px]">{meta}</div>}
          {actions && <div className="mt-4 flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </div>
    </motion.header>
  );
}
