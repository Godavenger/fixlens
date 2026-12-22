import { describe, expect, it } from "vitest";
import { projectBox2D } from "@fixlens/shared";

describe("AR Overlay Projection Integration", () => {
  it("projects router WAN port normalized coordinates cleanly onto 16:9 bench stage", () => {
    const projected = projectBox2D(
      [370, 200, 595, 360],
      { width: 1000, height: 562 },
      { width: 1000, height: 562 },
      "contain"
    );
    expect(projected.x).toBe(200);
    expect(projected.width).toBe(160);
    expect(projected.y).toBeCloseTo(207.94, 1);
    expect(projected.height).toBeCloseTo(126.45, 1);
  });
});
