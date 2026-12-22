import { describe, expect, it } from "vitest";
import { computeMediaViewport, projectBox2D } from "./geometry.js";
import { ServerToClientEventSchema } from "./protocol.js";

describe("computeMediaViewport", () => {
  it("letterboxes widescreen media inside a square container in contain mode", () => {
    const vp = computeMediaViewport(
      { width: 1000, height: 1000 },
      { width: 1600, height: 800 },
      "contain"
    );
    expect(vp.renderedWidth).toBe(1000);
    expect(vp.renderedHeight).toBe(500);
    expect(vp.offsetX).toBe(0);
    expect(vp.offsetY).toBe(250);
  });

  it("pillarboxes portrait Android camera video inside a 16:9 desktop preview", () => {
    const vp = computeMediaViewport(
      { width: 1600, height: 900 },
      { width: 900, height: 1600 },
      "contain"
    );
    expect(vp.renderedHeight).toBe(900);
    expect(vp.renderedWidth).toBeCloseTo(506.25, 2);
    expect(vp.offsetX).toBeCloseTo(546.875, 2);
    expect(vp.offsetY).toBe(0);
  });
});

describe("projectBox2D", () => {
  it("projects normalized [ymin, xmin, ymax, xmax] accurately onto letterboxed content", () => {
    const rect = projectBox2D(
      [200, 100, 600, 500],
      { width: 1000, height: 1000 },
      { width: 1000, height: 500 },
      "contain"
    );
    // Viewport offsetY = 250, renderedHeight = 500
    expect(rect.x).toBe(100);
    expect(rect.width).toBe(400);
    expect(rect.y).toBe(350);
    expect(rect.height).toBe(200);
    expect(rect.centerX).toBe(300);
    expect(rect.centerY).toBe(450);
  });

  it("normalizes inverted coordinate ordering safely", () => {
    const rect = projectBox2D(
      [800, 700, 200, 300],
      { width: 1000, height: 1000 },
      { width: 1000, height: 1000 }
    );
    expect(rect.x).toBe(300);
    expect(rect.y).toBe(200);
    expect(rect.width).toBe(400);
    expect(rect.height).toBe(600);
  });
});

describe("ServerToClientEventSchema", () => {
  it("validates ar.annotations payloads cleanly", () => {
    const parsed = ServerToClientEventSchema.parse({
      type: "ar.annotations",
      annotations: [
        {
          id: "ann-1",
          box_2d: [120, 240, 380, 560],
          label: "WAN Port (Blue RJ45)",
          kind: "bbox",
          severity: "info",
          stepIndex: 0,
        },
      ],
    });
    expect(parsed.type).toBe("ar.annotations");
  });
});
