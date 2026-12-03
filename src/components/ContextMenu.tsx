import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useUi, type MenuItem } from "@/stores/ui";
import { Icon } from "./Icon";

function MenuList({ items, x, y, onDone }: { items: MenuItem[]; x: number; y: number; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  const [open, setOpen] = useState<number | null>(null);
  const [subPos, setSubPos] = useState({ x: 0, y: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      x: Math.max(6, Math.min(x, window.innerWidth - r.width - 6)),
      y: Math.max(6, Math.min(y, window.innerHeight - r.height - 6)),
    });
  }, [x, y]);

  return (
    <>
      <motion.div
        ref={ref}
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.12 }}
        className="panel fixed z-[95] min-w-[210px] max-w-[280px] py-1.5"
        style={{ left: pos.x, top: pos.y }}
        role="menu"
        onContextMenu={(e) => e.preventDefault()}
      >
        {items.map((it, i) =>
          it.divider ? (
            <div key={i} className="mx-2 my-1 h-px" style={{ background: "rgb(var(--silver))" }} />
          ) : (
            <button
              key={i}
              role="menuitem"
              disabled={it.disabled}
              className={`mx-1 flex w-[calc(100%-8px)] items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors disabled:opacity-40 ${
                it.danger ? "text-red-600 hover:bg-red-50" : "hover:bg-sky/40"
              } ${open === i ? "bg-sky/40" : ""}`}
              onMouseEnter={(e) => {
                if (it.submenu) {
                  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  setSubPos({ x: r.right + 2, y: r.top - 6 });
                  setOpen(i);
                } else setOpen(null);
              }}
              onClick={() => {
                if (it.submenu) return;
                it.onClick?.();
                onDone();
              }}
            >
              {it.icon && <Icon name={it.icon} size={16} className="shrink-0 opacity-80" />}
              <span className="flex-1 truncate">{it.label}</span>
              {it.submenu && <Icon name="forward" size={12} className="opacity-60" />}
            </button>
          ),
        )}
      </motion.div>
      {open !== null && items[open]?.submenu && (
        <MenuList
          items={items[open].submenu!}
          x={subPos.x + 220 > window.innerWidth ? pos.x - 222 : subPos.x}
          y={subPos.y}
          onDone={onDone}
        />
      )}
    </>
  );
}

export function ContextMenu() {
  const menu = useUi((s) => s.menu);
  const close = useUi((s) => s.closeMenu);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[role=menu]")) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("blur", close);
    };
  }, [menu, close]);
  if (!menu) return null;
  return <MenuList key={`${menu.x},${menu.y}`} items={menu.items} x={menu.x} y={menu.y} onDone={close} />;
}
