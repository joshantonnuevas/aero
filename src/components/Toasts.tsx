import { AnimatePresence, motion } from "framer-motion";
import { useUi } from "@/stores/ui";
import { Icon } from "./Icon";

export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed bottom-[112px] left-1/2 z-[80] flex w-[420px] -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="panel pointer-events-auto flex w-full items-center gap-3 px-4 py-2.5 text-[13px]"
            role={t.kind === "error" ? "alert" : "status"}
          >
            <span className={t.kind === "error" ? "text-red-500" : "text-ocean"}>
              <Icon name={t.kind === "error" ? "info" : t.kind === "success" ? "check" : "sparkle"} size={18} />
            </span>
            <span className="flex-1">{t.text}</span>
            <button className="icon-btn h-6 w-6" onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <Icon name="close" size={12} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
