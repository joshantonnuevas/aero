import { isTauri } from "./ipc";
import { toast } from "@/stores/ui";

const AUDIO = ["mp3", "wav", "flac", "aac", "m4a", "ogg", "oga", "opus", "webm", "weba", "mp4"];

async function dialog() {
  if (!isTauri) {
    toast("File pickers are available in the desktop app.", "error");
    return null;
  }
  return import("@tauri-apps/plugin-dialog");
}

export async function pickAudioFiles(): Promise<string[]> {
  const d = await dialog();
  if (!d) return [];
  const r = await d.open({ multiple: true, title: "Import music files", filters: [{ name: "Audio", extensions: AUDIO }] });
  return Array.isArray(r) ? r : r ? [r] : [];
}

export async function pickFolder(): Promise<string | null> {
  const d = await dialog();
  if (!d) return null;
  const r = await d.open({ directory: true, multiple: false, title: "Choose a music folder" });
  return typeof r === "string" ? r : null;
}

export async function pickImage(): Promise<string | null> {
  const d = await dialog();
  if (!d) return null;
  const r = await d.open({ multiple: false, title: "Choose playlist artwork", filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] });
  return typeof r === "string" ? r : null;
}
