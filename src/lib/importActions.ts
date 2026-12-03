import { useLibrary } from "@/stores/library";
import { pickAudioFiles, pickFolder } from "./dialogs";

export async function importFolderFlow() {
  const dir = await pickFolder();
  if (dir) await useLibrary.getState().importFolder(dir);
}

export async function importFilesFlow() {
  const files = await pickAudioFiles();
  if (files.length) await useLibrary.getState().importFiles(files);
}
