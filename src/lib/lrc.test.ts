import { describe, expect, it } from "vitest";
import { activeLine, parseLrc } from "./lrc";
import { shuffled } from "./shuffle";
import { formatTime } from "./format";
import { searchTracks, groupAlbums } from "./libraryViews";
import type { Track } from "@/types";

describe("lrc", () => {
  it("parses multi-stamp lines and offsets", () => {
    const lines = parseLrc("[offset:+500]\n[00:01.00][00:05.50]Hello\n[00:03.2]World\n[ar:Someone]");
    expect(lines.map((l) => l.text)).toEqual(["Hello", "World", "Hello"]);
    expect(lines[0].time).toBeCloseTo(0.5);
    expect(lines[1].time).toBeCloseTo(2.7);
  });
  it("finds the active line", () => {
    const lines = parseLrc("[00:01.00]a\n[00:02.00]b\n[00:03.00]c");
    expect(activeLine(lines, 0.2)).toBe(-1);
    expect(activeLine(lines, 2.5)).toBe(1);
    expect(activeLine(lines, 99)).toBe(2);
  });
});

describe("utils", () => {
  it("shuffle keeps the pinned item first and all items", () => {
    const items = [1, 2, 3, 4, 5, 6];
    const s = shuffled(items, 4);
    expect(s[0]).toBe(4);
    expect([...s].sort()).toEqual(items);
  });
  it("formats times", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(65.9)).toBe("1:05");
    expect(formatTime(3725)).toBe("1:02:05");
  });
});

const t = (id: number, title: string, artist: string, album: string, trackNo: number): Track => ({
  id, path: `/m/${id}.mp3`, title, artist, album, albumArtist: null, genre: "Pop", year: 2004, trackNo, discNo: 1,
  duration: 200, artwork: null, format: "mp3", bitrate: 320, sampleRate: 44100, fileSize: 1, liked: false, likedAt: null,
  playCount: 0, lastPlayed: null, addedAt: id,
});

describe("library views", () => {
  const lib = [t(1, "Glass Sky", "Aqua Line", "Blue Hour", 2), t(2, "Frost", "Aqua Line", "Blue Hour", 1), t(3, "Skyline", "Other", "Neo", 1)];
  it("groups albums in track order", () => {
    const albums = groupAlbums(lib);
    expect(albums).toHaveLength(2);
    expect(albums[0].tracks.map((x) => x.title)).toEqual(["Frost", "Glass Sky"]);
  });
  it("ranks title matches first", () => {
    expect(searchTracks(lib, "sky").map((x) => x.id)).toEqual([3, 1]);
    expect(searchTracks(lib, "aqua frost").map((x) => x.id)).toEqual([2]);
  });
});
