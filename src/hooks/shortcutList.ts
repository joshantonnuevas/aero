/** System-wide shortcuts. Ctrl+Alt+P is used for play/pause because Ctrl+Alt+Space is often taken (IMEs, launchers). */
export const GLOBAL_SHORTCUTS = [
  { accel: "CommandOrControl+Alt+P", label: "Ctrl+Alt+P", action: "toggle" },
  { accel: "CommandOrControl+Alt+Right", label: "Ctrl+Alt+→", action: "next" },
  { accel: "CommandOrControl+Alt+Left", label: "Ctrl+Alt+←", action: "prev" },
  { accel: "CommandOrControl+Alt+Up", label: "Ctrl+Alt+↑", action: "up" },
  { accel: "CommandOrControl+Alt+Down", label: "Ctrl+Alt+↓", action: "down" },
] as const;

export const SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: "Play / pause", keys: ["Space"] },
  { label: "Next track", keys: ["Ctrl", "→"] },
  { label: "Previous track", keys: ["Ctrl", "←"] },
  { label: "Seek forward / back 5s", keys: ["→", "←"] },
  { label: "Volume up / down", keys: ["↑", "↓"] },
  { label: "Mute", keys: ["M"] },
  { label: "Shuffle", keys: ["S"] },
  { label: "Repeat mode", keys: ["R"] },
  { label: "Like current song", keys: ["L"] },
  { label: "Search", keys: ["Ctrl", "F"] },
  { label: "Queue", keys: ["Q"] },
  { label: "Lyrics", keys: ["Y"] },
  { label: "Mini player", keys: ["Ctrl", "M"] },
  { label: "Back / forward", keys: ["Alt", "←/→"] },
  { label: "Shortcut help", keys: ["?"] },
  { label: "Global: play / pause", keys: ["Ctrl", "Alt", "P"] },
  { label: "Global: next / previous", keys: ["Ctrl", "Alt", "→/←"] },
  { label: "Global: volume", keys: ["Ctrl", "Alt", "↑/↓"] },
  { label: "Media keys", keys: ["⏯", "⏭", "⏮"] },
];
