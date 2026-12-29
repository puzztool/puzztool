import {
  getBoxDims,
  getVisiblePeers,
  idxOf,
  maskToDigits,
  rcOf,
  type SudokuPuzzle,
} from "puzzle-lib/sudoku";
import { SUDOKU_COLOR_PALETTE, type CreateTool } from "./sudokuConstants";
import { CELL, getEdgeMarkCoords, svgEl } from "./sudokuBoardGeometry";
import type { SudokuBoardState } from "./SudokuBoardView";

export interface DragPreviewState {
  isDragging: boolean;
  dragMode: CreateTool | "select" | null;
  dragPath: readonly number[];
}

export interface DerivedHighlights {
  reachableSet: Set<number>;
  activeHighlightDigit: number;
  cageLabelCells: Set<number>;
  hintHighlightSet: Set<number>;
  hintTarget: number;
}

export function computeDerivedHighlights(
  state: SudokuBoardState,
): DerivedHighlights {
  const { puzzle, solveState, mode, selectedCells, highlightedDigit, hint } =
    state;
  const { settings } = state;

  const reachableSet = new Set<number>();
  if (
    mode === "solve" &&
    settings.highlightReachable &&
    selectedCells.size > 0
  ) {
    let common: Set<number> | null = null;
    for (const idx of selectedCells) {
      // Highlight only geometric sightlines (row/col/box + knight/king) so the
      // board stays readable; auto-elimination still uses cages and renbans.
      const peers = getVisiblePeers(puzzle, idx, {
        includeKnight: true,
        includeKing: true,
        includeCages: false,
        includeRenbans: false,
      });
      if (common === null) {
        common = peers;
      } else {
        for (const p of Array.from(common)) {
          if (!peers.has(p)) common.delete(p);
        }
      }
    }
    if (common) {
      for (const p of common) {
        if (!selectedCells.has(p)) reachableSet.add(p);
      }
    }
  }

  let activeHighlightDigit = highlightedDigit || 0;
  if (
    !activeHighlightDigit &&
    mode === "solve" &&
    settings.highlightSameDigit &&
    selectedCells.size === 1
  ) {
    const onlyIdx = [...selectedCells][0];
    const v = puzzle.givens[onlyIdx] || solveState.values[onlyIdx];
    if (v) activeHighlightDigit = v;
  }

  const cageLabelCells = new Set<number>();
  for (const cage of puzzle.cages) {
    if (cage.sum !== null && cage.cells.length > 0) {
      cageLabelCells.add(Math.min(...cage.cells));
    }
  }

  return {
    reachableSet,
    activeHighlightDigit,
    cageLabelCells,
    hintHighlightSet: new Set<number>(hint?.highlightCells ?? []),
    hintTarget: hint?.targetCell ?? -1,
  };
}

export function renderBackgroundLayer(
  state: SudokuBoardState,
  drag: DragPreviewState,
  derived: DerivedHighlights,
): SVGGElement {
  const {
    puzzle,
    solveState,
    mode,
    selectedCells,
    conflicts,
    settings,
    draftCageCells,
  } = state;
  const size = puzzle.size;
  const gridPx = size * CELL;
  const layerBg = svgEl("g", { class: "layer-bg" });

  layerBg.appendChild(
    svgEl("rect", {
      x: 0,
      y: 0,
      width: gridPx,
      height: gridPx,
      fill: "var(--sudoku-cell-bg)",
    }),
  );

  const activeDraftCage =
    drag.isDragging && drag.dragMode === "cage"
      ? new Set(drag.dragPath)
      : new Set(draftCageCells);

  for (let idx = 0; idx < size * size; idx++) {
    const { row, col } = rcOf(idx, size);
    const x = col * CELL;
    const y = row * CELL;

    if (mode === "solve" && solveState.colors[idx]) {
      const pal = SUDOKU_COLOR_PALETTE[solveState.colors[idx]];
      if (pal && pal.hex !== "transparent") {
        layerBg.appendChild(
          svgEl("rect", {
            x,
            y,
            width: CELL,
            height: CELL,
            fill: pal.hex,
          }),
        );
      }
    }

    if (derived.reachableSet.has(idx)) {
      layerBg.appendChild(
        svgEl("rect", {
          x,
          y,
          width: CELL,
          height: CELL,
          class: "cell-reachable",
        }),
      );
    }

    if (mode === "solve" && derived.activeHighlightDigit > 0) {
      const val = puzzle.givens[idx] || solveState.values[idx];
      const bit = 1 << (derived.activeHighlightDigit - 1);
      const matchesVal = val === derived.activeHighlightDigit;
      const matchesNote =
        !val &&
        settings.highlightDigitInNotes &&
        ((solveState.centerMarks[idx] & bit) !== 0 ||
          (solveState.edgeMarks[idx] & bit) !== 0);
      if (matchesVal) {
        layerBg.appendChild(
          svgEl("rect", {
            x,
            y,
            width: CELL,
            height: CELL,
            class: "cell-digit-match",
          }),
        );
      } else if (matchesNote) {
        layerBg.appendChild(
          svgEl("rect", {
            x,
            y,
            width: CELL,
            height: CELL,
            class: "cell-note-match",
          }),
        );
      }
    }

    if (derived.hintHighlightSet.has(idx)) {
      layerBg.appendChild(
        svgEl("rect", {
          x: x + 2,
          y: y + 2,
          width: CELL - 4,
          height: CELL - 4,
          class: "cell-hint-support",
        }),
      );
    }
    if (idx === derived.hintTarget) {
      layerBg.appendChild(
        svgEl("rect", {
          x: x + 2,
          y: y + 2,
          width: CELL - 4,
          height: CELL - 4,
          class: "cell-hint-target",
        }),
      );
    }

    if (activeDraftCage.has(idx)) {
      layerBg.appendChild(
        svgEl("rect", {
          x: x + 2,
          y: y + 2,
          width: CELL - 4,
          height: CELL - 4,
          class: "cell-cage-draft",
        }),
      );
    }

    if (selectedCells.has(idx)) {
      layerBg.appendChild(
        svgEl("rect", {
          x,
          y,
          width: CELL,
          height: CELL,
          class: "cell-selected",
        }),
      );
      layerBg.appendChild(
        svgEl("rect", {
          x: x + 2.5,
          y: y + 2.5,
          width: CELL - 5,
          height: CELL - 5,
          fill: "none",
          class: "cell-selected-border",
        }),
      );
    }

    if (settings.highlightConflicts && conflicts?.conflictCells.has(idx)) {
      layerBg.appendChild(
        svgEl("rect", {
          x: x + 1,
          y: y + 1,
          width: CELL - 2,
          height: CELL - 2,
          class: "cell-conflict",
        }),
      );
    }
  }

  return layerBg;
}

export function renderGridLayer(puzzle: SudokuPuzzle): SVGGElement {
  const size = puzzle.size;
  const gridPx = size * CELL;
  const layerGrid = svgEl("g", { class: "layer-grid" });

  const { boxRows, boxCols } = getBoxDims(size);
  for (let i = 1; i < size; i++) {
    const isBoxH = i % boxRows === 0;
    layerGrid.appendChild(
      svgEl("line", {
        x1: 0,
        y1: i * CELL,
        x2: gridPx,
        y2: i * CELL,
        stroke: isBoxH ? "var(--sudoku-box-line)" : "var(--sudoku-grid-line)",
        "stroke-width": isBoxH ? 4.2 : 1.5,
      }),
    );
    const isBoxV = i % boxCols === 0;
    layerGrid.appendChild(
      svgEl("line", {
        x1: i * CELL,
        y1: 0,
        x2: i * CELL,
        y2: gridPx,
        stroke: isBoxV ? "var(--sudoku-box-line)" : "var(--sudoku-grid-line)",
        "stroke-width": isBoxV ? 4.2 : 1.5,
      }),
    );
  }
  layerGrid.appendChild(
    svgEl("rect", {
      x: 0,
      y: 0,
      width: gridPx,
      height: gridPx,
      fill: "none",
      stroke: "var(--sudoku-outer-frame)",
      "stroke-width": 5.5,
    }),
  );
  return layerGrid;
}

export function renderCellTextLayer(
  state: SudokuBoardState,
  derived: DerivedHighlights,
  idPrefix = "sudoku-grid",
): SVGGElement {
  const { puzzle, solveState, mode, selectedCells, conflicts, hint, settings } =
    state;
  const size = puzzle.size;
  const layerText = svgEl("g", { class: "layer-text" });

  for (let row = 0; row < size; row++) {
    const rowGroup = svgEl("g", { role: "row" });
    layerText.appendChild(rowGroup);
    for (let col = 0; col < size; col++) {
      const idx = idxOf(row, col, size);
      const x = col * CELL;
      const y = row * CELL;

      const given = puzzle.givens[idx];
      const entered = mode === "solve" ? solveState.values[idx] : 0;
      const isConflict =
        settings.highlightConflicts && !!conflicts?.conflictCells.has(idx);
      const valueLabel = given
        ? `given ${given}`
        : entered
          ? `value ${entered}`
          : "empty";
      const cellGroup = svgEl("g", {
        id: `${idPrefix}-cell-${idx}`,
        role: "gridcell",
        "aria-selected": String(selectedCells.has(idx)),
        "aria-label": `Row ${row + 1} Column ${col + 1}, ${valueLabel}`,
      });
      rowGroup.appendChild(cellGroup);

      if (given) {
        cellGroup.appendChild(
          svgEl(
            "text",
            {
              x: x + 50,
              y: y + 71,
              "text-anchor": "middle",
              class: isConflict ? "digit-given digit-conflict" : "digit-given",
            },
            String(given),
          ),
        );
      } else if (entered) {
        cellGroup.appendChild(
          svgEl(
            "text",
            {
              x: x + 50,
              y: y + 71,
              "text-anchor": "middle",
              class: isConflict ? "digit-user digit-conflict" : "digit-user",
            },
            String(entered),
          ),
        );
      } else if (mode === "solve") {
        if (idx === derived.hintTarget && hint?.digit) {
          cellGroup.appendChild(
            svgEl(
              "text",
              {
                x: x + 50,
                y: y + 71,
                "text-anchor": "middle",
                class: "digit-hint-preview",
              },
              String(hint.digit),
            ),
          );
          continue;
        }

        const edgeMask = solveState.edgeMarks[idx];
        if (edgeMask) {
          const digits = maskToDigits(edgeMask, size);
          const hasLabel = derived.cageLabelCells.has(idx);
          digits.forEach((d, pos) => {
            const [mx, my] = getEdgeMarkCoords(digits.length, pos, hasLabel);
            const isHi =
              derived.activeHighlightDigit === d &&
              settings.highlightDigitInNotes;
            cellGroup.appendChild(
              svgEl(
                "text",
                {
                  x: x + mx,
                  y: y + my,
                  "text-anchor": "middle",
                  class: isHi ? "mark-edge mark-highlighted" : "mark-edge",
                },
                String(d),
              ),
            );
          });
        }

        const centerMask = solveState.centerMarks[idx];
        if (centerMask) {
          const digits = maskToDigits(centerMask, size);
          const fontSize =
            digits.length <= 4 ? 24 : digits.length <= 6 ? 20 : 16;
          const textEl = svgEl("text", {
            x: x + 50,
            y: y + 58,
            "text-anchor": "middle",
            class: "mark-center",
            "font-size": fontSize,
          });
          digits.forEach((d) => {
            const isHi =
              derived.activeHighlightDigit === d &&
              settings.highlightDigitInNotes;
            const tspan = svgEl(
              "tspan",
              isHi ? { class: "mark-highlighted" } : {},
              String(d),
            );
            textEl.appendChild(tspan);
          });
          cellGroup.appendChild(textEl);
        }
      }
    }
  }

  return layerText;
}
