import { describe, expect, it } from "vitest";
import { sameSong } from "./history";

describe("sameSong", () => {
  it("matches the same song from different albums or remasters", () => {
    expect(sameSong({ title: "Killer Queen", artist: "Queen" }, { title: "Killer Queen - Remastered 2011", artist: "Queen" })).toBe(true);
    expect(sameSong({ title: "Killer Queen", artist: "Queen" }, { title: "killer queen", artist: "QUEEN" })).toBe(true);
  });
  it("keeps different songs apart", () => {
    expect(sameSong({ title: "Killer Queen", artist: "Queen" }, { title: "Bohemian Rhapsody", artist: "Queen" })).toBe(false);
  });
});
