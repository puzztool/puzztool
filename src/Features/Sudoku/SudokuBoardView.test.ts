import { describe, expect, it, vi } from "vitest";
import {
  createEmptyPuzzle,
  createEmptySolveState,
  findConflicts,
} from "puzzle-lib/sudoku";
import {
  SudokuBoardView,
  type SudokuBoardCallbacks,
  type SudokuBoardState,
} from "./SudokuBoardView";
import { DEFAULT_SUDOKU_SETTINGS } from "./sudokuConstants";
import {
  getEdgeMarkCoords,
  MARGIN_SANDWICH,
  PAD_BASE,
} from "./sudokuBoardGeometry";

function makeCallbacks(
  overrides: Partial<SudokuBoardCallbacks> = {},
): SudokuBoardCallbacks {
  return {
    onSelectCells: vi.fn(),
    onToggleCellSelection: vi.fn(),
    onDragSelectCell: vi.fn(),
    onAddThermo: vi.fn(),
    onRemoveThermoAt: vi.fn(),
    onAddArrow: vi.fn(),
    onRemoveArrowAt: vi.fn(),
    onFinishCageDraft: vi.fn(),
    onEdgeToolClick: vi.fn(),
    onAddLine: vi.fn(),
    onRemoveLineAt: vi.fn(),
    onQuadrupleClick: vi.fn(),
    onSandwichClick: vi.fn(),
    ...overrides,
  };
}

function makeState(
  overrides: Partial<SudokuBoardState> = {},
): SudokuBoardState {
  return {
    puzzle: createEmptyPuzzle(9),
    solveState: createEmptySolveState(9),
    mode: "create",
    createTool: "thermo",
    selectedCells: new Set(),
    cursorCell: null,
    highlightedDigit: 0,
    conflicts: null,
    hint: null,
    settings: { ...DEFAULT_SUDOKU_SETTINGS },
    draftCageCells: [],
    ...overrides,
  };
}

function dispatchPointer(
  target: EventTarget,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  clientX: number,
  clientY: number,
  opts: { ctrlKey?: boolean; pointerId?: number } = {},
) {
  const ev = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX,
    clientY,
    ctrlKey: opts.ctrlKey ?? false,
  });
  Object.defineProperty(ev, "pointerType", { value: "mouse" });
  Object.defineProperty(ev, "pointerId", { value: opts.pointerId ?? 1 });
  target.dispatchEvent(ev);
}

function setupContainer(): HTMLDivElement {
  const container = document.createElement("div");
  const patchSvg = (svg: Element | null) => {
    if (!svg) return;
    const vbAttr = svg.getAttribute("viewBox") ?? "0 0 920 920";
    const [x, y, width, height] = vbAttr.split(" ").map(Number);
    Object.defineProperty(svg, "viewBox", {
      configurable: true,
      value: { baseVal: { x, y, width, height } },
    });
    svg.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width,
        height,
        right: width,
        bottom: height,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  };
  const origReplace = container.replaceChildren.bind(container);
  container.replaceChildren = (...nodes: Array<Node | string>) => {
    origReplace(...nodes);
    patchSvg(container.querySelector("svg"));
  };
  return container;
}

// Client coordinates include the board's base padding (and optional sandwich margin).
function gridToClient(
  gx: number,
  gy: number,
  sandwichMargin = false,
): [number, number] {
  const offset = PAD_BASE + (sandwichMargin ? MARGIN_SANDWICH : 0);
  return [gx + offset, gy + offset];
}

describe("SudokuBoardView interactions", () => {
  it("allows diagonal drags past an orthogonal neighbor corner without snapping", () => {
    const container = setupContainer();
    const onAddThermo = vi.fn();
    const view = new SudokuBoardView(container, makeCallbacks({ onAddThermo }));
    view.render(makeState());

    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    // Pass through the corner of (0,1) outside its 34px center tolerance radius.
    dispatchPointer(window, "pointermove", ...gridToClient(115, 95));
    dispatchPointer(window, "pointermove", ...gridToClient(150, 150));
    dispatchPointer(window, "pointerup", ...gridToClient(150, 150));

    expect(onAddThermo).toHaveBeenCalledTimes(1);
    expect(onAddThermo).toHaveBeenCalledWith([0, 10]);

    view.destroy();
  });

  it("still registers orthogonal drags passing through the neighbor center", () => {
    const container = setupContainer();
    const onAddThermo = vi.fn();
    const view = new SudokuBoardView(container, makeCallbacks({ onAddThermo }));
    view.render(makeState());

    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    dispatchPointer(window, "pointermove", ...gridToClient(140, 60));
    dispatchPointer(window, "pointerup", ...gridToClient(140, 60));

    expect(onAddThermo).toHaveBeenCalledTimes(1);
    expect(onAddThermo).toHaveBeenCalledWith([0, 1]);

    view.destroy();
  });

  it("supports backtracking during path drag and single-click removal", () => {
    const container = setupContainer();
    const onAddLine = vi.fn();
    const onRemoveLineAt = vi.fn();
    const view = new SudokuBoardView(
      container,
      makeCallbacks({ onAddLine, onRemoveLineAt }),
    );
    view.render(makeState({ createTool: "whisper" }));

    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    dispatchPointer(window, "pointermove", ...gridToClient(150, 50));
    dispatchPointer(window, "pointermove", ...gridToClient(250, 50));
    dispatchPointer(window, "pointermove", ...gridToClient(150, 50));
    dispatchPointer(window, "pointerup", ...gridToClient(150, 50));

    expect(onAddLine).toHaveBeenCalledWith("whisper", [0, 1]);

    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    dispatchPointer(window, "pointerup", ...gridToClient(50, 50));
    expect(onRemoveLineAt).toHaveBeenCalledWith("whisper", 0);

    view.destroy();
  });

  it("handles arrow creation/removal and killer cage drafting", () => {
    const container = setupContainer();
    const onAddArrow = vi.fn();
    const onRemoveArrowAt = vi.fn();
    const onFinishCageDraft = vi.fn();
    const view = new SudokuBoardView(
      container,
      makeCallbacks({ onAddArrow, onRemoveArrowAt, onFinishCageDraft }),
    );

    view.render(makeState({ createTool: "arrow" }));
    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    dispatchPointer(window, "pointermove", ...gridToClient(150, 50));
    dispatchPointer(window, "pointerup", ...gridToClient(150, 50));
    expect(onAddArrow).toHaveBeenCalledWith(0, [1]);

    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    dispatchPointer(window, "pointerup", ...gridToClient(50, 50));
    expect(onRemoveArrowAt).toHaveBeenCalledWith(0);

    view.render(makeState({ createTool: "cage" }));
    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    dispatchPointer(window, "pointermove", ...gridToClient(150, 50));
    dispatchPointer(window, "pointerup", ...gridToClient(150, 50));
    expect(onFinishCageDraft).toHaveBeenCalledWith([0, 1]);

    view.destroy();
  });

  it("hit-tests edges, quadruple vertices, and sandwich margins", () => {
    const container = setupContainer();
    const onEdgeToolClick = vi.fn();
    const onQuadrupleClick = vi.fn();
    const onSandwichClick = vi.fn();
    const view = new SudokuBoardView(
      container,
      makeCallbacks({ onEdgeToolClick, onQuadrupleClick, onSandwichClick }),
    );

    view.render(makeState({ createTool: "kropki-w" }));
    dispatchPointer(container, "pointerdown", ...gridToClient(95, 50));
    expect(onEdgeToolClick).toHaveBeenCalledWith("h:0,0", "kropki-w");

    dispatchPointer(container, "pointerdown", ...gridToClient(50, 95));
    expect(onEdgeToolClick).toHaveBeenCalledWith("v:0,0", "kropki-w");

    view.render(makeState({ createTool: "quadruple" }));
    dispatchPointer(container, "pointerdown", ...gridToClient(100, 100));
    expect(onQuadrupleClick).toHaveBeenCalledWith(0, 0);

    view.render(makeState({ createTool: "sandwich" }));
    dispatchPointer(container, "pointerdown", ...gridToClient(-25, 150, true));
    expect(onSandwichClick).toHaveBeenCalledWith("row", 1);

    dispatchPointer(container, "pointerdown", ...gridToClient(250, -25, true));
    expect(onSandwichClick).toHaveBeenCalledWith("col", 2);

    view.destroy();
  });

  it("supports drag selection, additive removal, ignores secondary pointers, and blurs focused inputs", () => {
    const container = setupContainer();
    document.body.appendChild(container);
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    expect(document.activeElement).toBe(input);

    const onSelectCells = vi.fn();
    const onToggleCellSelection = vi.fn();
    const onDragSelectCell = vi.fn();
    const view = new SudokuBoardView(
      container,
      makeCallbacks({ onSelectCells, onToggleCellSelection, onDragSelectCell }),
    );

    view.render(
      makeState({
        mode: "solve",
        selectedCells: new Set([0, 1]),
      }),
    );

    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50), {
      ctrlKey: true,
      pointerId: 1,
    });
    expect(document.activeElement).not.toBe(input);
    expect(onToggleCellSelection).toHaveBeenCalledWith(0);

    // Secondary pointer movement must not interfere with the active drag.
    dispatchPointer(window, "pointermove", ...gridToClient(250, 50), {
      pointerId: 2,
    });
    expect(onDragSelectCell).not.toHaveBeenCalled();

    dispatchPointer(window, "pointermove", ...gridToClient(150, 50), {
      pointerId: 1,
    });
    expect(onDragSelectCell).toHaveBeenCalledWith(1, "remove");
    dispatchPointer(window, "pointerup", ...gridToClient(150, 50), {
      pointerId: 1,
    });

    view.destroy();
    expect(container.querySelector("svg")).toBeNull();
    input.remove();
    container.remove();
  });

  it("renders ARIA grid semantics, variant layers, conflicts, and hides marks under hint previews", () => {
    const container = setupContainer();
    const puzzle = createEmptyPuzzle(6);
    puzzle.givens[0] = 1;
    puzzle.givens[1] = 1;
    puzzle.thermos = [[0, 1]];
    puzzle.arrows = [{ circle: 6, shaft: [7, 8] }];
    puzzle.cages = [{ cells: [12, 13, 18], sum: 10 }];
    puzzle.regionSumLines = [[2, 3]];
    puzzle.tenLines = [[19, 20]];
    puzzle.kropkiMode = "partial";
    puzzle.kropki = { "h:0,0": "W" };
    puzzle.xvMode = "partial";
    puzzle.xv = { "h:0,0": "X" };
    puzzle.quadruples = [{ row: 0, col: 0, digits: [1, 2, 3, 4] }];
    puzzle.sandwichRows[0] = 5;

    const solveState = createEmptySolveState(6);
    solveState.centerMarks[2] = 1 << 2;
    solveState.edgeMarks[2] = 1 << 3;
    solveState.colors[3] = 2;

    const conflicts = findConflicts(puzzle, puzzle.givens);
    const view = new SudokuBoardView(container, makeCallbacks());
    view.render(
      makeState({
        puzzle,
        solveState,
        mode: "solve",
        selectedCells: new Set([0]),
        conflicts,
        hint: {
          type: "move",
          title: "Place 3",
          explanation: "Forced",
          targetCell: 2,
          digit: 3,
          highlightCells: [0],
        },
      }),
    );

    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("role")).toBe("grid");
    expect(svg?.getAttribute("tabindex")).toBe("0");
    expect(container.querySelectorAll('[role="row"]')).toHaveLength(6);
    expect(container.querySelectorAll('[role="gridcell"]')).toHaveLength(36);
    expect(container.querySelector(".thermo")).not.toBeNull();
    expect(container.querySelector(".arrow-constraint")).not.toBeNull();
    expect(container.querySelector(".killer-cage")).not.toBeNull();
    expect(container.querySelector(".tenline-badge-text")?.textContent).toBe(
      "10",
    );
    expect(container.querySelector(".quadruple-clue")).not.toBeNull();
    expect(container.querySelector(".layer-sandwich")).not.toBeNull();
    expect(container.querySelector(".digit-conflict")).not.toBeNull();
    expect(container.querySelector(".digit-hint-preview")?.textContent).toBe(
      "3",
    );
    expect(container.querySelector(".mark-center")).toBeNull();
    expect(container.querySelector(".mark-edge")).toBeNull();

    view.destroy();
  });

  it("preserves keyboard focus on the SVG across re-renders without stealing external focus", () => {
    const container = setupContainer();
    document.body.appendChild(container);
    const otherButton = document.createElement("button");
    document.body.appendChild(otherButton);

    const view = new SudokuBoardView(container, makeCallbacks());
    const state = makeState({ mode: "solve" });
    view.render(state);

    const firstSvg = container.querySelector("svg");
    expect(firstSvg).not.toBeNull();
    firstSvg?.focus();
    expect(document.activeElement).toBe(firstSvg);

    view.render(makeState({ mode: "solve", selectedCells: new Set([1]) }));
    const secondSvg = container.querySelector("svg");
    expect(secondSvg).not.toBe(firstSvg);
    expect(document.activeElement).toBe(secondSvg);

    otherButton.focus();
    expect(document.activeElement).toBe(otherButton);
    view.render(makeState({ mode: "solve", selectedCells: new Set([2]) }));
    expect(document.activeElement).toBe(otherButton);

    view.destroy();
    otherButton.remove();
    container.remove();
  });

  it("spaces all 9 edge marks without overlapping a top-left Killer cage sum", () => {
    const coords = Array.from({ length: 9 }, (_, i) =>
      getEdgeMarkCoords(9, i, true),
    );
    for (const [x, y] of coords) {
      // Cage sum pill spans x in [4, 34] and y in [3, 25].
      expect(x > 38 || y > 30).toBe(true);
    }
    for (let i = 0; i < coords.length; i++) {
      for (let j = i + 1; j < coords.length; j++) {
        const dist = Math.hypot(
          coords[i][0] - coords[j][0],
          coords[i][1] - coords[j][1],
        );
        expect(dist).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it("ignores pointercancel without committing or removing constraints and clears previews immediately", () => {
    const container = setupContainer();
    const onAddThermo = vi.fn();
    const onRemoveThermoAt = vi.fn();
    const onFinishCageDraft = vi.fn();
    const view = new SudokuBoardView(
      container,
      makeCallbacks({ onAddThermo, onRemoveThermoAt, onFinishCageDraft }),
    );
    view.render(makeState({ createTool: "thermo" }));

    // Canceled multi-cell drag must not add a thermo and must clear the preview.
    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    dispatchPointer(window, "pointermove", ...gridToClient(150, 50));
    expect(container.querySelector(".thermo-draft")).not.toBeNull();
    dispatchPointer(window, "pointercancel", ...gridToClient(150, 50));
    expect(onAddThermo).not.toHaveBeenCalled();
    expect(onRemoveThermoAt).not.toHaveBeenCalled();
    expect(container.querySelector(".thermo-draft")).toBeNull();

    // Canceled single-cell touch must not remove an existing thermo bulb.
    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    dispatchPointer(window, "pointercancel", ...gridToClient(50, 50));
    expect(onRemoveThermoAt).not.toHaveBeenCalled();

    // Canceled cage drag must not finish a cage draft and must clear preview.
    view.render(makeState({ createTool: "cage" }));
    dispatchPointer(container, "pointerdown", ...gridToClient(50, 50));
    dispatchPointer(window, "pointermove", ...gridToClient(150, 50));
    expect(container.querySelector(".cell-cage-draft")).not.toBeNull();
    dispatchPointer(window, "pointercancel", ...gridToClient(150, 50));
    expect(onFinishCageDraft).not.toHaveBeenCalled();
    expect(container.querySelector(".cell-cage-draft")).toBeNull();

    view.destroy();
  });

  it("exposes the active cursor cell via aria-activedescendant with stable cell IDs", () => {
    const container = setupContainer();
    const view = new SudokuBoardView(container, makeCallbacks());

    view.render(makeState({ mode: "solve", cursorCell: null }));
    let svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-activedescendant")).toBeNull();

    view.render(
      makeState({
        mode: "solve",
        selectedCells: new Set([4]),
        cursorCell: 4,
      }),
    );
    svg = container.querySelector("svg");
    const activeId = svg?.getAttribute("aria-activedescendant");
    expect(activeId).toBeTruthy();
    const activeCell = activeId
      ? container.querySelector(`#${CSS.escape(activeId)}`)
      : null;
    expect(activeCell?.getAttribute("role")).toBe("gridcell");
    expect(activeCell?.getAttribute("aria-selected")).toBe("true");
    expect(activeCell?.getAttribute("aria-label")).toContain("Row 1 Column 5");

    // Re-rendering keeps cell IDs stable for the same board instance.
    view.render(
      makeState({
        mode: "solve",
        selectedCells: new Set([4, 5]),
        cursorCell: 5,
      }),
    );
    const sameCellAfterRerender = activeId
      ? container.querySelector(`#${CSS.escape(activeId)}`)
      : null;
    expect(sameCellAfterRerender?.getAttribute("aria-label")).toContain(
      "Row 1 Column 5",
    );
    const nextActiveId = container
      .querySelector("svg")
      ?.getAttribute("aria-activedescendant");
    expect(nextActiveId).not.toBe(activeId);
    expect(
      nextActiveId
        ? container
            .querySelector(`#${CSS.escape(nextActiveId)}`)
            ?.getAttribute("aria-label")
        : null,
    ).toContain("Row 1 Column 6");

    view.destroy();
  });
});
