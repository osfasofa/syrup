// THE DISC — the app's basic circular object, formalized (owner, 2026-09-01):
// a platter edge, a playable band, a label, a hole. A spool drawn as a
// record; the same anatomy the instrument's platter wears. Call it a disc,
// a plate, a record, vinyl — the confusion is part of the game.
export interface DiscFormat {
  /** label's outer edge, as a fraction of the disc radius */
  label: number;
  /** the hole, as a fraction of the disc radius */
  hole: number;
}

/** A 45 wears a big hole and a proud label; a 33 a slender spindle. */
export const DISC_FORMATS: Record<'45' | '33', DiscFormat> = {
  '45': { label: 0.4, hole: 0.14 },
  '33': { label: 0.34, hole: 0.05 },
};

export interface DiscGeo {
  rimR: number;
  labelR: number;
  holeR: number;
}

export function discGeo(fmt: DiscFormat, R: number): DiscGeo {
  return { rimR: R * 0.96, labelR: R * fmt.label, holeR: R * fmt.hole };
}

/**
 * The groove's radius at progress s in [0,1]: it BEGINS on the rim circle
 * and ENDS on the label circle, and at both ends its pitch decays to zero —
 * the spiral eases off the platter edge, and at the far end it flattens
 * onto the label, visibly becoming the event horizon.
 */
export function grooveR(s: number, geo: DiscGeo): number {
  const t = Math.min(1, Math.max(0, s));
  // smootherstep: zero first AND second derivative at both ends — the
  // merge dwells on each circle before winding.
  const e = t * t * t * (t * (t * 6 - 15) + 10);
  return geo.rimR - e * (geo.rimR - geo.labelR);
}

/** Rim, label circle, hole — the disc's anatomy, drawn. */
export function drawDisc(g: CanvasRenderingContext2D, cx: number, cy: number, geo: DiscGeo, edge: string, face = '#100b13'): void {
  g.fillStyle = face;
  g.beginPath();
  g.arc(cx, cy, geo.rimR, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = edge;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, geo.labelR, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, geo.holeR, 0, Math.PI * 2);
  g.stroke();
}
