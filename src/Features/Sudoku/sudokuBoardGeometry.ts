import { idxOf, rcOf, type GridSize } from "puzzle-lib/sudoku";
import {
  EDGE_TOOLS,
  LINE_TOOL_META,
  type CreateTool,
  type EdgeTool,
  type LineProp,
  type LineTool,
} from "./sudokuConstants";

export const SVG_NS = "http://www.w3.org/2000/svg";
export const CELL = 100;
export const MARGIN_SANDWICH = 54;
export const PAD_BASE = 10;
// Keep drag entry within 34 units of a cell center so diagonal drags past an
// orthogonal neighbor's corner do not accidentally snap into that neighbor.
export const PATH_CENTER_RADIUS = 34;

export interface ColoredLineSpec {
  tool: LineTool;
  prop: LineProp;
  stroke: string;
  width: number;
  opacity: number;
  regionTicks?: boolean;
  tenBadge?: boolean;
}

export const COLORED_LINE_SPECS: readonly ColoredLineSpec[] = [
  {
    tool: "palindrome",
    prop: LINE_TOOL_META.palindrome.prop,
    stroke: LINE_TOOL_META.palindrome.swatch,
    width: 12,
    opacity: 0.78,
  },
  {
    tool: "parity",
    prop: LINE_TOOL_META.parity.prop,
    stroke: LINE_TOOL_META.parity.swatch,
    width: 11,
    opacity: 0.82,
  },
  {
    tool: "sameparity",
    prop: LINE_TOOL_META.sameparity.prop,
    stroke: LINE_TOOL_META.sameparity.swatch,
    width: 11,
    opacity: 0.82,
  },
  {
    tool: "whisper",
    prop: LINE_TOOL_META.whisper.prop,
    stroke: LINE_TOOL_META.whisper.swatch,
    width: 11,
    opacity: 0.78,
  },
  {
    tool: "renban",
    prop: LINE_TOOL_META.renban.prop,
    stroke: LINE_TOOL_META.renban.swatch,
    width: 11,
    opacity: 0.78,
  },
  {
    tool: "modular",
    prop: LINE_TOOL_META.modular.prop,
    stroke: LINE_TOOL_META.modular.swatch,
    width: 11,
    opacity: 0.78,
  },
  {
    tool: "regionsum",
    prop: LINE_TOOL_META.regionsum.prop,
    stroke: LINE_TOOL_META.regionsum.swatch,
    width: 11,
    opacity: 0.8,
    regionTicks: true,
  },
  {
    tool: "tenline",
    prop: LINE_TOOL_META.tenline.prop,
    stroke: LINE_TOOL_META.tenline.swatch,
    width: 9.5,
    opacity: 0.85,
    tenBadge: true,
  },
];

export interface BoardGeom {
  offsetX: number;
  offsetY: number;
  size: GridSize;
  showSandwichMargin: boolean;
}

export type HitResult =
  | { kind: "sandwichRow"; index: number }
  | { kind: "sandwichCol"; index: number }
  | {
      kind: "cell";
      row: number;
      col: number;
      idx: number;
      nearEdge: string | null;
      nearVertex: { row: number; col: number } | null;
      distFromCenter: number;
    };

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  text: string | null = null,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (text !== null) el.textContent = text;
  return el;
}

export function isLineTool(tool: CreateTool): tool is LineTool {
  return Object.prototype.hasOwnProperty.call(LINE_TOOL_META, tool);
}

export function isEdgeTool(tool: CreateTool): tool is EdgeTool {
  return EDGE_TOOLS.has(tool);
}

export function buildCageOutlineSegments(
  cells: readonly number[],
  size: number,
): Array<[number, number, number, number]> {
  const set = new Set(cells);
  const INSET = 8;
  const segs: Array<[number, number, number, number]> = [];

  const has = (row: number, col: number): boolean =>
    row >= 0 &&
    row < size &&
    col >= 0 &&
    col < size &&
    set.has(idxOf(row, col, size));

  for (const idx of cells) {
    const { row, col } = rcOf(idx, size);
    const x = col * CELL;
    const y = row * CELL;

    const top = has(row - 1, col);
    const bottom = has(row + 1, col);
    const left = has(row, col - 1);
    const right = has(row, col + 1);

    if (!top) {
      // Extend by ±INSET when a diagonal neighbor belongs to the cage so
      // concave L/T inner corners form clean miter joins instead of gaps.
      const x1 = !left ? x + INSET : has(row - 1, col - 1) ? x - INSET : x;
      const x2 = !right
        ? x + CELL - INSET
        : has(row - 1, col + 1)
          ? x + CELL + INSET
          : x + CELL;
      segs.push([x1, y + INSET, x2, y + INSET]);
    }
    if (!bottom) {
      const x1 = !left ? x + INSET : has(row + 1, col - 1) ? x - INSET : x;
      const x2 = !right
        ? x + CELL - INSET
        : has(row + 1, col + 1)
          ? x + CELL + INSET
          : x + CELL;
      segs.push([x1, y + CELL - INSET, x2, y + CELL - INSET]);
    }
    if (!left) {
      const y1 = !top ? y + INSET : has(row - 1, col - 1) ? y - INSET : y;
      const y2 = !bottom
        ? y + CELL - INSET
        : has(row + 1, col - 1)
          ? y + CELL + INSET
          : y + CELL;
      segs.push([x + INSET, y1, x + INSET, y2]);
    }
    if (!right) {
      const y1 = !top ? y + INSET : has(row - 1, col + 1) ? y - INSET : y;
      const y2 = !bottom
        ? y + CELL - INSET
        : has(row + 1, col + 1)
          ? y + CELL + INSET
          : y + CELL;
      segs.push([x + CELL - INSET, y1, x + CELL - INSET, y2]);
    }
  }
  return segs;
}

export function getEdgeMarkCoords(
  count: number,
  idxInList: number,
  hasCageLabelTopLeft: boolean,
): [number, number] {
  if (hasCageLabelTopLeft) {
    // Keep the top-left corner clear for the Killer cage sum pill without
    // collapsing adjacent mark slots onto one another.
    const slots4WithCage: Array<[number, number]> = [
      [50, 24],
      [80, 24],
      [20, 86],
      [80, 86],
    ];
    const slots9WithCage: Array<[number, number]> = [
      [52, 23],
      [80, 23],
      [20, 46],
      [80, 46],
      [20, 68],
      [80, 68],
      [20, 89],
      [50, 89],
      [80, 89],
    ];
    const table = count <= 4 ? slots4WithCage : slots9WithCage;
    return table[idxInList] ?? [50, 50];
  }

  const slots4: Array<[number, number]> = [
    [20, 24],
    [80, 24],
    [20, 86],
    [80, 86],
  ];
  const slots9: Array<[number, number]> = [
    [20, 23],
    [50, 23],
    [80, 23],
    [18, 55],
    [82, 55],
    [20, 87],
    [50, 87],
    [80, 87],
    [50, 41],
  ];
  const table = count <= 4 ? slots4 : slots9;
  return table[idxInList] ?? [50, 50];
}

export function hitTestBoardCoords(
  gx: number,
  gy: number,
  geom: BoardGeom,
): HitResult | null {
  const { size, showSandwichMargin } = geom;
  const total = size * CELL;

  if (showSandwichMargin) {
    if (gx >= -MARGIN_SANDWICH && gx < -4 && gy >= 0 && gy < total) {
      const row = Math.floor(gy / CELL);
      if (row >= 0 && row < size) return { kind: "sandwichRow", index: row };
    }
    if (gy >= -MARGIN_SANDWICH && gy < -4 && gx >= 0 && gx < total) {
      const col = Math.floor(gx / CELL);
      if (col >= 0 && col < size) return { kind: "sandwichCol", index: col };
    }
  }

  if (gx < 0 || gy < 0 || gx >= total || gy >= total) return null;

  const col = Math.min(size - 1, Math.max(0, Math.floor(gx / CELL)));
  const row = Math.min(size - 1, Math.max(0, Math.floor(gy / CELL)));
  const cellIdx = idxOf(row, col, size);

  const localX = gx - col * CELL;
  const localY = gy - row * CELL;
  const EDGE_THRESH = 24;
  let nearEdge: string | null = null;
  const dLeft = col > 0 ? localX : 999;
  const dRight = col < size - 1 ? CELL - localX : 999;
  const dTop = row > 0 ? localY : 999;
  const dBottom = row < size - 1 ? CELL - localY : 999;
  const minD = Math.min(dLeft, dRight, dTop, dBottom);
  if (minD <= EDGE_THRESH) {
    if (minD === dLeft) nearEdge = `h:${row},${col - 1}`;
    else if (minD === dRight) nearEdge = `h:${row},${col}`;
    else if (minD === dTop) nearEdge = `v:${row - 1},${col}`;
    else if (minD === dBottom) nearEdge = `v:${row},${col}`;
  }

  let nearVertex: { row: number; col: number } | null = null;
  const vr = Math.round(gy / CELL) - 1;
  const vc = Math.round(gx / CELL) - 1;
  if (vr >= 0 && vr < size - 1 && vc >= 0 && vc < size - 1) {
    const vx = (vc + 1) * CELL;
    const vy = (vr + 1) * CELL;
    if (Math.hypot(gx - vx, gy - vy) <= 30) {
      nearVertex = { row: vr, col: vc };
    }
  }

  const distFromCenter = Math.hypot(localX - CELL / 2, localY - CELL / 2);

  return {
    kind: "cell",
    row,
    col,
    idx: cellIdx,
    nearEdge,
    nearVertex,
    distFromCenter,
  };
}
