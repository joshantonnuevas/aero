import { convertFileSrc } from "@tauri-apps/api/core";
import { isTauri } from "./ipc";

/** Turns a local file path into a URL the WebView can load (Tauri asset protocol). */
export function fileUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:|data:|blob:|asset:)/.test(path)) return path;
  return isTauri ? convertFileSrc(path) : path;
}
