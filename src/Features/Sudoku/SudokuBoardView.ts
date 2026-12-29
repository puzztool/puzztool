import {
  rcOf,
  type ConflictReport,
  type GridSize,
  type HintResult,
  type SolveState,
  type SudokuPuzzle,
} from "puzzle-lib/sudoku";
import {
  PATH_TOOLS,
  type CreateTool,
  type EdgeTool,
  type LineTool,
  type SudokuDisplaySettings,
} from "./sudokuConstants";
import {
  CELL,
  hitTestBoardCoords,
  isEdgeTool,
  isLineTool,
  MARGIN_SANDWICH,
  PAD_BASE,
  PATH_CENTER_RADIUS,
  svgEl,
  type BoardGeom,
  type HitResult,
} from "./sudokuBoardGeometry";
import {
  computeDerivedHighlights,
  renderBackgroundLayer,
  renderCellTextLayer,
  renderGridLayer,
} from "./sudokuBoardGridLayers";
import {
  renderEdgeAndQuadLayer,
  renderSandwichLayer,
  renderVariantUnderlayLayer,
} from "./sudokuBoardVariantLayers";

export interface SudokuBoardState {
  puzzle: SudokuPuzzle;
  solveState: SolveState;
  mode: "solve" | "create";
  createTool: CreateTool;
  selectedCells: Set<number>;
  cursorCell: number | null;
  highlightedDigit: number;
  conflicts: ConflictReport | null;
  hint: HintResult | null;
  settings: SudokuDisplaySettings;
  draftCageCells: number[];
}

export interface SudokuBoardCallbacks {
  onSelectCells: (cells: number[], additive: boolean) => void;
  onToggleCellSelection: (idx: number) => void;
  onDragSelectCell: (idx: number, action: "add" | "remove") => void;
  onAddThermo: (path: number[]) => void;
  onRemoveThermoAt: (bulbIdx: number) => void;
  onAddArrow: (circle: number, shaft: number[]) => void;
  onRemoveArrowAt: (circleIdx: number) => void;
  onFinishCageDraft: (cells: number[]) => void;
  onEdgeToolClick: (edgeKey: string, tool: EdgeTool) => void;
  onAddLine: (tool: LineTool, path: number[]) => void;
  onRemoveLineAt: (tool: LineTool, cellIdx: number) => void;
  onQuadrupleClick: (row: number, col: number) => void;
  onSandwichClick: (axis: "row" | "col", index: number) => void;
}

let nextBoardInstanceId = 1;

export class SudokuBoardView {
  private readonly container: HTMLElement;
  private readonly idPrefix = `sudoku-grid-${nextBoardInstanceId++}`;
  private callbacks: SudokuBoardCallbacks;
  private svg: SVGSVGElement | null = null;
  private geom: BoardGeom = {
    offsetX: PAD_BASE,
    offsetY: PAD_BASE,
    size: 9,
    showSandwichMargin: false,
  };
  private isDragging = false;
  private activePointerId: number | null = null;
  private dragMode: CreateTool | "select" | null = null;
  private dragPath: number[] = [];
  private dragAction: "add" | "remove" = "add";
  private lastState: SudokuBoardState | null = null;
  private renderCount = 0;

  constructor(container: HTMLElement, callbacks: SudokuBoardCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.container.addEventListener("pointerdown", this.handlePointerDown);
  }

  setCallbacks(callbacks: SudokuBoardCallbacks): void {
    this.callbacks = callbacks;
  }

  destroy(): void {
    this.container.removeEventListener("pointerdown", this.handlePointerDown);
    this.detachDragListeners();
    this.container.replaceChildren();
    this.svg = null;
    this.lastState = null;
  }

  private attachDragListeners(): void {
    window.addEventListener("pointermove", this.handlePointerMove);
    window.addEventListener("pointerup", this.handlePointerUp);
    window.addEventListener("pointercancel", this.handlePointerUp);
  }

  private detachDragListeners(): void {
    window.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerup", this.handlePointerUp);
    window.removeEventListener("pointercancel", this.handlePointerUp);
  }

  private clientToBoardCoords(
    clientX: number,
    clientY: number,
  ): { gx: number; gy: number; size: GridSize } | null {
    if (!this.svg || !this.lastState) return null;
    const rect = this.svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const vb = this.svg.viewBox.baseVal;
    const svgX = ((clientX - rect.left) / rect.width) * vb.width + vb.x;
    const svgY = ((clientY - rect.top) / rect.height) * vb.height + vb.y;
    const { offsetX, offsetY, size } = this.geom;
    return { gx: svgX - offsetX, gy: svgY - offsetY, size };
  }

  private hitTest(clientX: number, clientY: number): HitResult | null {
    const pt = this.clientToBoardCoords(clientX, clientY);
    if (!pt) return null;
    return hitTestBoardCoords(pt.gx, pt.gy, this.geom);
  }

  private readonly handlePointerDown = (ev: PointerEvent): void => {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    if (!this.lastState || this.isDragging) return;

    const hit = this.hitTest(ev.clientX, ev.clientY);
    if (!hit) return;

    // Blur any focused form field before preventing default so subsequent digit
    // keystrokes go to the board rather than staying trapped in Title/Author inputs.
    if (
      document.activeElement instanceof HTMLElement &&
      !this.container.contains(document.activeElement)
    ) {
      document.activeElement.blur();
    }
    ev.preventDefault();
    const { mode, createTool } = this.lastState;

    if (hit.kind === "sandwichRow" || hit.kind === "sandwichCol") {
      if (mode === "create") {
        this.callbacks.onSandwichClick(
          hit.kind === "sandwichRow" ? "row" : "col",
          hit.index,
        );
      }
      return;
    }

    if (mode === "create" && isEdgeTool(createTool)) {
      if (hit.nearEdge) {
        this.callbacks.onEdgeToolClick(hit.nearEdge, createTool);
      }
      return;
    }

    if (mode === "create" && createTool === "quadruple") {
      if (hit.nearVertex) {
        this.callbacks.onQuadrupleClick(hit.nearVertex.row, hit.nearVertex.col);
      }
      return;
    }

    if (mode === "create" && createTool === "sandwich") {
      this.callbacks.onSelectCells([hit.idx], false);
      return;
    }

    if (
      mode === "create" &&
      (PATH_TOOLS.has(createTool) || createTool === "cage")
    ) {
      this.isDragging = true;
      this.activePointerId = ev.pointerId;
      this.dragMode = createTool;
      this.dragPath = [hit.idx];
      this.attachDragListeners();
      this.render(this.lastState);
      return;
    }

    const additive = ev.ctrlKey || ev.metaKey || ev.shiftKey;
    this.isDragging = true;
    this.activePointerId = ev.pointerId;
    this.dragMode = "select";
    this.dragPath = [hit.idx];
    this.attachDragListeners();

    if (
      additive &&
      this.lastState.selectedCells.has(hit.idx) &&
      this.lastState.selectedCells.size > 1
    ) {
      this.dragAction = "remove";
      this.callbacks.onToggleCellSelection(hit.idx);
    } else {
      this.dragAction = "add";
      this.callbacks.onSelectCells([hit.idx], additive);
    }
  };

  private readonly handlePointerMove = (ev: PointerEvent): void => {
    if (!this.isDragging || !this.lastState || !this.dragMode) return;
    if (
      this.activePointerId !== null &&
      ev.pointerId !== this.activePointerId
    ) {
      return;
    }
    const hit = this.hitTest(ev.clientX, ev.clientY);
    if (!hit || hit.kind !== "cell") return;

    const idx = hit.idx;
    if (this.dragMode === "select") {
      if (!this.dragPath.includes(idx)) {
        this.dragPath.push(idx);
        this.callbacks.onDragSelectCell(idx, this.dragAction);
      }
      return;
    }

    if (PATH_TOOLS.has(this.dragMode)) {
      if (hit.distFromCenter > PATH_CENTER_RADIUS) return;
      const prev = this.dragPath[this.dragPath.length - 1];
      if (idx === prev) return;
      if (
        this.dragPath.length >= 2 &&
        idx === this.dragPath[this.dragPath.length - 2]
      ) {
        this.dragPath.pop();
        this.render(this.lastState);
        return;
      }
      if (!this.dragPath.includes(idx)) {
        const size = this.lastState.puzzle.size;
        const a = rcOf(prev, size);
        const b = rcOf(idx, size);
        if (Math.abs(a.row - b.row) <= 1 && Math.abs(a.col - b.col) <= 1) {
          this.dragPath.push(idx);
          this.render(this.lastState);
        }
      }
      return;
    }

    if (this.dragMode === "cage") {
      if (!this.dragPath.includes(idx)) {
        this.dragPath.push(idx);
        this.render(this.lastState);
      }
    }
  };

  private readonly handlePointerUp = (ev: PointerEvent): void => {
    if (!this.isDragging) return;
    if (
      this.activePointerId !== null &&
      ev.pointerId !== this.activePointerId
    ) {
      return;
    }
    const mode = this.dragMode;
    const path = this.dragPath.slice();
    this.isDragging = false;
    this.activePointerId = null;
    this.dragMode = null;
    this.dragPath = [];
    this.detachDragListeners();

    if (ev.type === "pointercancel") {
      if (mode !== "select" && this.lastState) {
        this.render(this.lastState);
      }
      return;
    }

    const countBefore = this.renderCount;
    if (mode === "thermo") {
      if (path.length >= 2) this.callbacks.onAddThermo(path);
      else if (path.length === 1) this.callbacks.onRemoveThermoAt(path[0]);
    } else if (mode === "arrow") {
      if (path.length >= 2) this.callbacks.onAddArrow(path[0], path.slice(1));
      else if (path.length === 1) this.callbacks.onRemoveArrowAt(path[0]);
    } else if (mode && mode !== "select" && isLineTool(mode)) {
      if (path.length >= 2) this.callbacks.onAddLine(mode, path);
      else if (path.length === 1) this.callbacks.onRemoveLineAt(mode, path[0]);
    } else if (mode === "cage") {
      if (path.length >= 1) this.callbacks.onFinishCageDraft(path);
    }

    // Defer clearing the draft preview so a batched React state update renders
    // directly with the committed constraint instead of flickering it away for a frame.
    if (mode !== "select") {
      queueMicrotask(() => {
        if (this.renderCount === countBefore && this.lastState) {
          this.render(this.lastState);
        }
      });
    }
  };

  render(state: SudokuBoardState): void {
    this.renderCount++;
    this.lastState = state;
    const { puzzle, mode, createTool } = state;

    const size = puzzle.size;
    const gridPx = size * CELL;
    const hasAnySandwich =
      puzzle.sandwichRows.some((v) => v !== null) ||
      puzzle.sandwichCols.some((v) => v !== null);
    const showSandwichMargin =
      hasAnySandwich || (mode === "create" && createTool === "sandwich");

    const offsetX = PAD_BASE + (showSandwichMargin ? MARGIN_SANDWICH : 0);
    const offsetY = PAD_BASE + (showSandwichMargin ? MARGIN_SANDWICH : 0);
    const totalW = offsetX + gridPx + PAD_BASE;
    const totalH = offsetY + gridPx + PAD_BASE;

    this.geom = { offsetX, offsetY, size, showSandwichMargin };

    const activeCellIdx =
      state.cursorCell !== null &&
      state.cursorCell >= 0 &&
      state.cursorCell < size * size
        ? state.cursorCell
        : null;
    const svgAttrs: Record<string, string | number> = {
      viewBox: `0 0 ${totalW} ${totalH}`,
      class: "sudoku-svg",
      role: "grid",
      tabindex: 0,
      "aria-label": `${size} by ${size} Sudoku board`,
    };
    if (activeCellIdx !== null) {
      svgAttrs["aria-activedescendant"] =
        `${this.idPrefix}-cell-${activeCellIdx}`;
    }
    const svg = svgEl("svg", svgAttrs);

    const boardGroup = svgEl("g", {
      transform: `translate(${offsetX}, ${offsetY})`,
    });
    svg.appendChild(boardGroup);

    const drag = {
      isDragging: this.isDragging,
      dragMode: this.dragMode,
      dragPath: this.dragPath,
    };
    const derived = computeDerivedHighlights(state);

    // Layer z-order: cell backgrounds -> variant underlays (below grid lines so
    // borders stay crisp) -> grid lines -> edge/vertex markers (straddling lines)
    // -> digits/notes (always legible on top) -> outer sandwich clues.
    boardGroup.appendChild(renderBackgroundLayer(state, drag, derived));
    boardGroup.appendChild(renderVariantUnderlayLayer(puzzle, drag));
    boardGroup.appendChild(renderGridLayer(puzzle));
    boardGroup.appendChild(renderEdgeAndQuadLayer(state));
    boardGroup.appendChild(renderCellTextLayer(state, derived, this.idPrefix));
    if (showSandwichMargin) {
      boardGroup.appendChild(renderSandwichLayer(state));
    }

    const hadFocus =
      this.svg !== null && this.svg.contains(document.activeElement);
    this.svg = svg;
    this.container.replaceChildren(svg);
    if (hadFocus) {
      // Preserve keyboard focus across full SVG rebuilds without scrolling the viewport.
      svg.focus({ preventScroll: true });
    }
  }
}
