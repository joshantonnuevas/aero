import { create } from "zustand";
import type { Route } from "@/types";

export interface Toast {
  id: number;
  kind: "info" | "success" | "error";
  text: string;
}

export type Modal =
  | { type: "add-to-playlist"; trackIds: number[] }
  | { type: "new-playlist"; trackIds?: number[] }
  | { type: "edit-playlist"; id: number }
  | { type: "add-songs"; playlistId: number }
  | { type: "confirm"; title: string; body: string; confirmLabel: string; danger?: boolean; onConfirm: () => void | Promise<void> }
  | { type: "shortcuts" };

export interface MenuItem {
  label: string;
  icon?: string;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
  submenu?: MenuItem[];
}

interface UiState {
  /** Global shortcuts another app already owns (skipped at startup). */
  takenShortcuts: string[];
  setTakenShortcuts: (keys: string[]) => void;
  route: Route;
  back: Route[];
  forward: Route[];
  queueOpen: boolean;
  lyricsOpen: boolean;
  mini: boolean;
  toasts: Toast[];
  modal: Modal | null;
  menu: { x: number; y: number; items: MenuItem[] } | null;
  navigate: (r: Route) => void;
  goBack: () => void;
  goForward: () => void;
  toggleQueue: () => void;
  toggleLyrics: () => void;
  setMini: (m: boolean) => void;
  toast: (text: string, kind?: Toast["kind"]) => void;
  dismissToast: (id: number) => void;
  openModal: (m: Modal) => void;
  closeModal: () => void;
  openMenu: (x: number, y: number, items: MenuItem[]) => void;
  closeMenu: () => void;
}

let toastId = 0;
const same = (a: Route, b: Route) => JSON.stringify(a) === JSON.stringify(b);

export const useUi = create<UiState>((set, get) => ({
  route: { name: "home" },
  back: [],
  forward: [],
  queueOpen: false,
  lyricsOpen: false,
  mini: false,
  toasts: [],
  takenShortcuts: [],
  setTakenShortcuts: (takenShortcuts) => set({ takenShortcuts }),
  modal: null,
  menu: null,
  navigate: (r) => {
    const cur = get().route;
    if (same(cur, r)) return;
    set({ route: r, back: [...get().back.slice(-49), cur], forward: [], menu: null });
  },
  goBack: () => {
    const { back, route, forward } = get();
    if (!back.length) return;
    set({ route: back[back.length - 1], back: back.slice(0, -1), forward: [route, ...forward] });
  },
  goForward: () => {
    const { back, route, forward } = get();
    if (!forward.length) return;
    set({ route: forward[0], forward: forward.slice(1), back: [...back, route] });
  },
  toggleQueue: () => set((s) => ({ queueOpen: !s.queueOpen, lyricsOpen: s.queueOpen ? s.lyricsOpen : false })),
  toggleLyrics: () => set((s) => ({ lyricsOpen: !s.lyricsOpen, queueOpen: s.lyricsOpen ? s.queueOpen : false })),
  setMini: (mini) => set({ mini }),
  toast: (text, kind = "info") => {
    if (get().toasts.some((t) => t.text === text)) return;
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, kind, text }] }));
    setTimeout(() => get().dismissToast(id), kind === "error" ? 6500 : 3500);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  openModal: (modal) => set({ modal, menu: null }),
  closeModal: () => set({ modal: null }),
  openMenu: (x, y, items) => set({ menu: { x, y, items } }),
  closeMenu: () => set({ menu: null }),
}));

export const toast = (text: string, kind?: Toast["kind"]) => useUi.getState().toast(text, kind);
