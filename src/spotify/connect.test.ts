import { describe, expect, it } from "vitest";
import { pickDevice } from "./connect";
import type { SpDevice } from "./types";

const dev = (id: string, name: string, type: string, is_active = false): SpDevice => ({ id, name, type, is_active, is_restricted: false, volume_percent: 50 });
const phone = dev("p", "Lyra's iPhone", "Smartphone", true);
const pc = dev("c", "DESKTOP-AERO", "Computer");
const laptop = dev("l", "LAPTOP", "Computer");

describe("pickDevice", () => {
  it("prefers this PC over an active phone", () => {
    expect(pickDevice([phone, laptop, pc], null, "DESKTOP-AERO")?.id).toBe("c");
  });
  it("falls back to any computer when the name doesn't match", () => {
    expect(pickDevice([phone, laptop], null, "DESKTOP-AERO")?.id).toBe("l");
  });
  it("never picks the phone automatically", () => {
    expect(pickDevice([phone], null, "DESKTOP-AERO")).toBeNull();
  });
  it("respects a device the user chose", () => {
    expect(pickDevice([phone, pc], "p", "DESKTOP-AERO")?.id).toBe("p");
  });
  it("ignores a chosen device that went offline", () => {
    expect(pickDevice([pc], "p", "DESKTOP-AERO")?.id).toBe("c");
  });
});
