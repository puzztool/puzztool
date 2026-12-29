import {
  allOrthogonalEdges,
  boxIndexOf,
  isKropkiActive,
  isXvActive,
  rcOf,
  type SudokuPuzzle,
} from "puzzle-lib/sudoku";
import { EDGE_TOOLS } from "./sudokuConstants";
import {
  buildCageOutlineSegments,
  CELL,
  COLORED_LINE_SPECS,
  MARGIN_SANDWICH,
  svgEl,
} from "./sudokuBoardGeometry";
import type { DragPreviewState } from "./sudokuBoardGridLayers";
import type { SudokuBoardState } from "./SudokuBoardView";

function appendThermometers(
  layer: SVGGElement,
  puzzle: SudokuPuzzle,
  drag: DragPreviewState,
): void {
  const size = puzzle.size;
  const allThermos: Array<readonly number[]> = [...puzzle.thermos];
  if (drag.isDragging && drag.dragMode === "thermo" && drag.dragPath.length) {
    allThermos.push(drag.dragPath);
  }
  for (let ti = 0; ti < allThermos.length; ti++) {
    const thermo = allThermos[ti];
    const isDraft = ti >= puzzle.thermos.length;
    const g = svgEl("g", { class: isDraft ? "thermo-draft" : "thermo" });
    const b0 = rcOf(thermo[0], size);
    const bx = b0.col * CELL + CELL / 2;
    const by = b0.row * CELL + CELL / 2;
    const fillStroke = isDraft
      ? "rgba(99, 102, 241, 0.45)"
      : "var(--sudoku-thermo)";

    if (thermo.length >= 2) {
      const pts = thermo
        .map((idx) => {
          const { row, col } = rcOf(idx, size);
          return `${col * CELL + CELL / 2},${row * CELL + CELL / 2}`;
        })
        .join(" ");
      g.appendChild(
        svgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: fillStroke,
          "stroke-width": 24,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        }),
      );
    }
    g.appendChild(svgEl("circle", { cx: bx, cy: by, r: 34, fill: fillStroke }));
    layer.appendChild(g);
  }
}

function appendColoredLines(
  layer: SVGGElement,
  puzzle: SudokuPuzzle,
  drag: DragPreviewState,
): void {
  const size = puzzle.size;
  for (const spec of COLORED_LINE_SPECS) {
    const savedLines = puzzle[spec.prop];
    const allLines: Array<readonly number[]> = [...savedLines];
    if (
      drag.isDragging &&
      drag.dragMode === spec.tool &&
      drag.dragPath.length >= 1
    ) {
      allLines.push(drag.dragPath);
    }
    for (let li = 0; li < allLines.length; li++) {
      const line = allLines[li];
      const isDraft = li >= savedLines.length;
      const g = svgEl("g", { class: `variant-line line-${spec.tool}` });

      if (line.length === 1) {
        const p0 = rcOf(line[0], size);
        g.appendChild(
          svgEl("circle", {
            cx: p0.col * CELL + CELL / 2,
            cy: p0.row * CELL + CELL / 2,
            r: spec.width * 0.75,
            fill: spec.stroke,
            opacity: 0.65,
          }),
        );
        layer.appendChild(g);
        continue;
      }

      const centers = line.map((idx) => {
        const { row, col } = rcOf(idx, size);
        return {
          x: col * CELL + CELL / 2,
          y: row * CELL + CELL / 2,
          row,
          col,
        };
      });
      const pts = centers.map((p) => `${p.x},${p.y}`).join(" ");
      g.appendChild(
        svgEl("polyline", {
          points: pts,
          fill: "none",
          stroke: spec.stroke,
          "stroke-width": isDraft ? spec.width + 2 : spec.width,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          opacity: isDraft ? 0.65 : spec.opacity,
        }),
      );

      if (spec.regionTicks) {
        for (let i = 0; i < centers.length - 1; i++) {
          const b1 = boxIndexOf(centers[i].row, centers[i].col, size);
          const b2 = boxIndexOf(centers[i + 1].row, centers[i + 1].col, size);
          if (b1 !== b2) {
            const mx = (centers[i].x + centers[i + 1].x) / 2;
            const my = (centers[i].y + centers[i + 1].y) / 2;
            g.appendChild(
              svgEl("circle", {
                cx: mx,
                cy: my,
                r: 6.5,
                fill: "var(--sudoku-region-tick-bg)",
                stroke: "#0891b2",
                "stroke-width": 2.5,
              }),
            );
          }
        }
      }

      if (spec.tenBadge && centers.length >= 2) {
        const mx = (centers[0].x + centers[1].x) / 2;
        const my = (centers[0].y + centers[1].y) / 2;
        g.appendChild(
          svgEl("rect", {
            x: mx - 12,
            y: my - 8.5,
            width: 24,
            height: 17,
            rx: 8,
            fill: "var(--sudoku-tenline-bg)",
            stroke: "var(--sudoku-tenline-stroke)",
            "stroke-width": 2,
          }),
        );
        g.appendChild(
          svgEl(
            "text",
            {
              x: mx,
              y: my + 4.2,
              "text-anchor": "middle",
              class: "tenline-badge-text",
            },
            "10",
          ),
        );
      }

      layer.appendChild(g);
    }
  }
}

function appendArrows(
  layer: SVGGElement,
  puzzle: SudokuPuzzle,
  drag: DragPreviewState,
): void {
  const size = puzzle.size;
  const allArrows: Array<{
    circle: number;
    shaft: readonly number[];
    draft?: boolean;
  }> = puzzle.arrows.map((a) => ({ circle: a.circle, shaft: a.shaft }));
  if (drag.isDragging && drag.dragMode === "arrow" && drag.dragPath.length) {
    allArrows.push({
      circle: drag.dragPath[0],
      shaft: drag.dragPath.slice(1),
      draft: true,
    });
  }

  for (const arrow of allArrows) {
    const strokeCol = arrow.draft ? "#6366f1" : "var(--sudoku-arrow)";
    const cRC = rcOf(arrow.circle, size);
    const cx = cRC.col * CELL + CELL / 2;
    const cy = cRC.row * CELL + CELL / 2;
    const R = 36;

    const g = svgEl("g", { class: "arrow-constraint" });
    g.appendChild(
      svgEl("circle", {
        cx,
        cy,
        r: R,
        fill: "var(--sudoku-arrow-circle-bg)",
        stroke: strokeCol,
        "stroke-width": 4.5,
      }),
    );

    if (arrow.shaft.length >= 1) {
      const centers = arrow.shaft.map((idx) => {
        const { row, col } = rcOf(idx, size);
        return { x: col * CELL + CELL / 2, y: row * CELL + CELL / 2 };
      });
      const dx0 = centers[0].x - cx;
      const dy0 = centers[0].y - cy;
      const d0 = Math.hypot(dx0, dy0) || 1;
      const startPt = { x: cx + (dx0 / d0) * R, y: cy + (dy0 / d0) * R };

      const allPts = [startPt, ...centers];
      const last = allPts[allPts.length - 1];
      const prev = allPts[allPts.length - 2];
      const dxl = last.x - prev.x;
      const dyl = last.y - prev.y;
      const dl = Math.hypot(dxl, dyl) || 1;
      const ux = dxl / dl;
      const uy = dyl / dl;

      const tipX = last.x - ux * 12;
      const tipY = last.y - uy * 12;
      const polyPts = [...allPts.slice(0, -1), { x: tipX, y: tipY }];

      g.appendChild(
        svgEl("polyline", {
          points: polyPts.map((p) => `${p.x},${p.y}`).join(" "),
          fill: "none",
          stroke: strokeCol,
          "stroke-width": 4.5,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        }),
      );

      const headLen = 19;
      const angle = Math.PI / 5;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const b1x = tipX - headLen * (ux * cosA - uy * sinA);
      const b1y = tipY - headLen * (uy * cosA + ux * sinA);
      const b2x = tipX - headLen * (ux * cosA + uy * sinA);
      const b2y = tipY - headLen * (uy * cosA - ux * sinA);

      g.appendChild(
        svgEl("polyline", {
          points: `${b1x},${b1y} ${tipX},${tipY} ${b2x},${b2y}`,
          fill: "none",
          stroke: strokeCol,
          "stroke-width": 4.5,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        }),
      );
    }
    layer.appendChild(g);
  }
}

function appendKillerCages(layer: SVGGElement, puzzle: SudokuPuzzle): void {
  const size = puzzle.size;
  for (const cage of puzzle.cages) {
    if (cage.cells.length === 0) continue;
    const g = svgEl("g", { class: "killer-cage" });
    const segs = buildCageOutlineSegments(cage.cells, size);
    const pathD = segs
      .map(([x1, y1, x2, y2]) => `M${x1},${y1} L${x2},${y2}`)
      .join(" ");
    g.appendChild(
      svgEl("path", {
        d: pathD,
        fill: "none",
        stroke: "var(--sudoku-cage-stroke)",
        "stroke-width": 2.2,
        "stroke-dasharray": "6 5",
        "stroke-linecap": "round",
      }),
    );

    if (cage.sum !== null) {
      const tlIdx = Math.min(...cage.cells);
      const { row, col } = rcOf(tlIdx, size);
      const lx = col * CELL + 4;
      const ly = row * CELL + 3;
      const sumStr = String(cage.sum);
      const pillW = sumStr.length > 1 ? 30 : 20;
      g.appendChild(
        svgEl("rect", {
          x: lx,
          y: ly,
          width: pillW,
          height: 22,
          rx: 3,
          fill: "var(--sudoku-cage-pill-bg)",
        }),
      );
      g.appendChild(
        svgEl(
          "text",
          { x: lx + 3, y: ly + 17, class: "cage-sum-text" },
          sumStr,
        ),
      );
    }
    layer.appendChild(g);
  }
}

export function renderVariantUnderlayLayer(
  puzzle: SudokuPuzzle,
  drag: DragPreviewState,
): SVGGElement {
  const layerUnder = svgEl("g", { class: "layer-underlay" });
  appendThermometers(layerUnder, puzzle, drag);
  appendColoredLines(layerUnder, puzzle, drag);
  appendArrows(layerUnder, puzzle, drag);
  appendKillerCages(layerUnder, puzzle);
  return layerUnder;
}

export function renderEdgeAndQuadLayer(state: SudokuBoardState): SVGGElement {
  const { puzzle, mode, createTool, conflicts, settings } = state;
  const size = puzzle.size;
  const layerEdges = svgEl("g", { class: "layer-edges" });

  const isEdgeToolActive = mode === "create" && EDGE_TOOLS.has(createTool);
  const kropkiOn = isKropkiActive(puzzle);
  const xvOn = isXvActive(puzzle);

  for (const e of allOrthogonalEdges(size)) {
    const mx = e.dir === "h" ? (e.col + 1) * CELL : e.col * CELL + CELL / 2;
    const my = e.dir === "h" ? e.row * CELL + CELL / 2 : (e.row + 1) * CELL;
    const km = kropkiOn ? puzzle.kropki[e.key] : undefined;
    const xm = xvOn ? puzzle.xv[e.key] : undefined;
    const isConflictEdge =
      settings.highlightConflicts && !!conflicts?.conflictEdges.has(e.key);

    if (isEdgeToolActive && !km && !xm) {
      layerEdges.appendChild(
        svgEl("circle", { cx: mx, cy: my, r: 9, class: "edge-hotspot" }),
      );
    }

    if (km || xm) {
      const both = !!(km && xm);
      const shift = both ? 16 : 0;
      const kOffX = e.dir === "v" ? -shift : 0;
      const kOffY = e.dir === "h" ? -shift : 0;
      const xOffX = e.dir === "v" ? shift : 0;
      const xOffY = e.dir === "h" ? shift : 0;

      if (km) {
        layerEdges.appendChild(
          svgEl("circle", {
            cx: mx + kOffX,
            cy: my + kOffY,
            r: 11.5,
            fill:
              km === "B"
                ? isConflictEdge
                  ? "#dc2626"
                  : "var(--sudoku-kropki-b-fill)"
                : "var(--sudoku-kropki-w-fill)",
            stroke: isConflictEdge
              ? "#dc2626"
              : km === "B"
                ? "var(--sudoku-kropki-b-stroke)"
                : "var(--sudoku-kropki-w-stroke)",
            "stroke-width": km === "B" ? 2.2 : 3.2,
          }),
        );
      }
      if (xm) {
        layerEdges.appendChild(
          svgEl(
            "text",
            {
              x: mx + xOffX,
              y: my + xOffY + 8.5,
              "text-anchor": "middle",
              class: isConflictEdge ? "xv-mark xv-conflict" : "xv-mark",
            },
            xm,
          ),
        );
      }
    } else if (isConflictEdge) {
      layerEdges.appendChild(
        svgEl("circle", {
          cx: mx,
          cy: my,
          r: 9,
          fill: "rgba(220, 38, 38, 0.2)",
          stroke: "#dc2626",
          "stroke-width": 2.5,
          "stroke-dasharray": "3 2",
        }),
      );
    }
  }

  const quadMap = new Map<string, (typeof puzzle.quadruples)[number]>();
  for (const q of puzzle.quadruples) {
    quadMap.set(`${q.row},${q.col}`, q);
  }
  if (mode === "create" && createTool === "quadruple") {
    for (let vr = 0; vr < size - 1; vr++) {
      for (let vc = 0; vc < size - 1; vc++) {
        if (quadMap.has(`${vr},${vc}`)) continue;
        layerEdges.appendChild(
          svgEl("circle", {
            cx: (vc + 1) * CELL,
            cy: (vr + 1) * CELL,
            r: 13,
            class: "edge-hotspot",
          }),
        );
      }
    }
  }

  for (const q of puzzle.quadruples) {
    if (q.digits.length === 0) continue;
    const qx = (q.col + 1) * CELL;
    const qy = (q.row + 1) * CELL;
    const key = `${q.row},${q.col}`;
    const isErr =
      settings.highlightConflicts && !!conflicts?.conflictQuads.has(key);
    const ds = q.digits;
    const radius = ds.length <= 2 ? 20 : 23;

    const g = svgEl("g", { class: "quadruple-clue" });
    g.appendChild(
      svgEl("circle", {
        cx: qx,
        cy: qy,
        r: radius,
        fill: isErr
          ? "var(--sudoku-quad-conflict-bg)"
          : "var(--sudoku-quad-bg)",
        stroke: isErr ? "#dc2626" : "var(--sudoku-quad-stroke)",
        "stroke-width": 2.4,
      }),
    );

    const textCls = isErr ? "quad-text quad-conflict" : "quad-text";
    if (ds.length === 1) {
      g.appendChild(
        svgEl(
          "text",
          {
            x: qx,
            y: qy + 7,
            "text-anchor": "middle",
            class: textCls,
            "font-size": 20,
          },
          String(ds[0]),
        ),
      );
    } else if (ds.length === 2) {
      g.appendChild(
        svgEl(
          "text",
          {
            x: qx - 7,
            y: qy + 6.5,
            "text-anchor": "middle",
            class: textCls,
            "font-size": 17,
          },
          String(ds[0]),
        ),
      );
      g.appendChild(
        svgEl(
          "text",
          {
            x: qx + 7,
            y: qy + 6.5,
            "text-anchor": "middle",
            class: textCls,
            "font-size": 17,
          },
          String(ds[1]),
        ),
      );
    } else if (ds.length === 3) {
      const coords: Array<[number, number]> = [
        [qx - 7.5, qy - 1],
        [qx + 7.5, qy - 1],
        [qx, qy + 14],
      ];
      ds.forEach((d, idx) => {
        g.appendChild(
          svgEl(
            "text",
            {
              x: coords[idx][0],
              y: coords[idx][1],
              "text-anchor": "middle",
              class: textCls,
              "font-size": 15.5,
            },
            String(d),
          ),
        );
      });
    } else {
      const coords: Array<[number, number]> = [
        [qx - 7.5, qy - 1],
        [qx + 7.5, qy - 1],
        [qx - 7.5, qy + 14],
        [qx + 7.5, qy + 14],
      ];
      ds.slice(0, 4).forEach((d, idx) => {
        g.appendChild(
          svgEl(
            "text",
            {
              x: coords[idx][0],
              y: coords[idx][1],
              "text-anchor": "middle",
              class: textCls,
              "font-size": 15,
            },
            String(d),
          ),
        );
      });
    }
    layerEdges.appendChild(g);
  }

  return layerEdges;
}

export function renderSandwichLayer(state: SudokuBoardState): SVGGElement {
  const { puzzle, mode, conflicts, settings } = state;
  const size = puzzle.size;
  const layerSw = svgEl("g", { class: "layer-sandwich" });

  const renderSlot = (
    axis: "row" | "col",
    i: number,
    val: number | null,
    isErr: boolean,
  ) => {
    const isRow = axis === "row";
    const cx = isRow ? -MARGIN_SANDWICH / 2 - 2 : i * CELL + CELL / 2;
    const cy = isRow ? i * CELL + CELL / 2 : -MARGIN_SANDWICH / 2 - 2;

    if (mode === "create") {
      layerSw.appendChild(
        svgEl("rect", {
          x: isRow ? -MARGIN_SANDWICH + 2 : i * CELL + 20,
          y: isRow ? i * CELL + 20 : -MARGIN_SANDWICH + 2,
          width: isRow ? MARGIN_SANDWICH - 10 : 60,
          height: isRow ? 60 : MARGIN_SANDWICH - 10,
          rx: 10,
          class: val !== null ? "sw-slot sw-slot-filled" : "sw-slot",
        }),
      );
    }
    if (val !== null) {
      layerSw.appendChild(
        svgEl(
          "text",
          {
            x: cx,
            y: cy + 11,
            "text-anchor": "middle",
            class: isErr ? "sw-text sw-conflict" : "sw-text",
          },
          String(val),
        ),
      );
    } else if (mode === "create") {
      layerSw.appendChild(
        svgEl(
          "text",
          {
            x: cx,
            y: cy + 8,
            "text-anchor": "middle",
            class: "sw-placeholder",
          },
          "+",
        ),
      );
    }
  };

  for (let i = 0; i < size; i++) {
    renderSlot(
      "row",
      i,
      puzzle.sandwichRows[i],
      settings.highlightConflicts && !!conflicts?.conflictSandwichRows.has(i),
    );
    renderSlot(
      "col",
      i,
      puzzle.sandwichCols[i],
      settings.highlightConflicts && !!conflicts?.conflictSandwichCols.has(i),
    );
  }

  return layerSw;
}
