import type { EqPreset } from "@/types";

// Gains in dB for 32, 64, 125, 250, 500, 1k, 2k, 4k, 8k, 16k Hz.
export const BUILTIN_PRESETS: EqPreset[] = [
  { name: "Flat", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], builtin: true },
  { name: "Bass Boost", gains: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0], builtin: true },
  { name: "Treble Boost", gains: [0, 0, 0, 0, 0, 1, 2, 4, 5, 6], builtin: true },
  { name: "Vocal", gains: [-2, -2, -1, 1, 3, 4, 3, 1, 0, -1], builtin: true },
  { name: "Rock", gains: [4, 3, 2, 0, -1, -1, 1, 3, 4, 4], builtin: true },
  { name: "Electronic", gains: [5, 4, 1, 0, -2, 1, 0, 2, 4, 5], builtin: true },
  { name: "Acoustic", gains: [3, 2, 1, 1, 2, 2, 3, 3, 2, 1], builtin: true },
  { name: "Y2K Club", gains: [6, 5, 2, -1, -2, 0, 2, 3, 5, 4], builtin: true },
  { name: "Late Night", gains: [2, 2, 1, 0, -1, -2, -2, -1, 0, 0], builtin: true },
  { name: "Lo-Fi", gains: [3, 2, 1, 0, 0, -1, -3, -5, -7, -9], builtin: true },
];
