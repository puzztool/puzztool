import { describe, expect, it } from "vitest";
import { createEmptyPuzzle, idxOf } from "puzzle-lib/sudoku";
import reducer, {
  addArrow,
  addCage,
  addLine,
  addThermo,
  applyCellColor,
  applySolvedCells,
  changeGridSize,
  clearAllSandwiches,
  clearBoard,
  clearGivenCells,
  clearKropki,
  clearSolveCells,
  clearXv,
  hasBoardContent,
  hasCustomPuzzleEdits,
  hasSolveProgress,
  inputGivenDigit,
  inputSolveDigit,
  loadPuzzle,
  redoCreate,
  redoSolve,
  removeArrowAt,
  removeArrowByIndex,
  removeCageByIndex,
  removeLineAt,
  removeLineByIndex,
  removeQuadruple,
  removeQuadrupleByIndex,
  removeThermoAt,
  removeThermoByIndex,
  resetSolveProgress,
  selectTab,
  setGlobalRule,
  setKropkiMode,
  setPuzzleAuthor,
  setPuzzleTitle,
  setQuadruple,
  setSandwich,
  setXvMode,
  toggleEdgeConstraint,
  undoCreate,
  undoSolve,
  updateSettings,
} from "./sudokuSlice";

import { getSudokuSamples } from "./sudokuSamples";

function emptyState(size: 6 | 9 = 6, tab: "solve" | "create" = "solve") {
  return reducer(
    undefined,
    loadPuzzle({ puzzle: createEmptyPuzzle(size), tab }),
  );
}

describe("sudokuSlice", () => {
  it("normalizes null tab selection to undefined and strips solve entries under givens", () => {
    const start = emptyState(6, "solve");
    expect(reducer(start, selectTab(null)).selectedTab).toBeUndefined();

    let state = reducer(
      start,
      inputSolveDigit({ cells: [0], digit: 3, forcedMode: "value" }),
    );
    state = reducer(
      state,
      inputSolveDigit({ cells: [1], digit: 4, forcedMode: "center" }),
    );
    state = reducer(state, selectTab("create"));
    state = reducer(state, inputGivenDigit({ cells: [0, 1], digit: 5 }));
    state = reducer(state, selectTab("solve"));

    expect(state.solveState.values[0]).toBe(0);
    expect(state.solveState.centerMarks[1]).toBe(0);
  });

  it("handles Kropki none/partial/full transitions cleanly", () => {
    let state = emptyState(6, "create");
    expect(state.puzzle.kropkiMode).toBe("none");

    state = reducer(
      state,
      toggleEdgeConstraint({ edgeKey: "h:0,0", tool: "kropki-w" }),
    );
    expect(state.puzzle.kropkiMode).toBe("partial");
    expect(state.puzzle.kropki["h:0,0"]).toBe("W");

    state = reducer(
      state,
      toggleEdgeConstraint({ edgeKey: "h:0,0", tool: "kropki-w" }),
    );
    expect(state.puzzle.kropki["h:0,0"]).toBeUndefined();

    state = reducer(
      state,
      toggleEdgeConstraint({ edgeKey: "h:0,0", tool: "kropki-b" }),
    );
    state = reducer(state, setKropkiMode("none"));
    expect(state.puzzle.kropkiMode).toBe("none");
    expect(Object.keys(state.puzzle.kropki)).toHaveLength(0);

    state = reducer(state, setKropkiMode("full"));
    state = reducer(
      state,
      toggleEdgeConstraint({ edgeKey: "h:0,1", tool: "kropki-b" }),
    );
    state = reducer(state, clearKropki());
    expect(state.puzzle.kropkiMode).toBe("full");
    expect(Object.keys(state.puzzle.kropki)).toHaveLength(0);
  });

  it("handles XV none/partial/full transitions cleanly", () => {
    let state = emptyState(6, "create");
    state = reducer(
      state,
      toggleEdgeConstraint({ edgeKey: "v:1,2", tool: "xv-x" }),
    );
    expect(state.puzzle.xvMode).toBe("partial");
    expect(state.puzzle.xv["v:1,2"]).toBe("X");

    state = reducer(state, clearXv());
    expect(state.puzzle.xvMode).toBe("none");
    expect(Object.keys(state.puzzle.xv)).toHaveLength(0);

    state = reducer(state, setXvMode("full"));
    state = reducer(
      state,
      toggleEdgeConstraint({ edgeKey: "v:1,2", tool: "xv-v" }),
    );
    state = reducer(state, clearXv());
    expect(state.puzzle.xvMode).toBe("full");
    expect(Object.keys(state.puzzle.xv)).toHaveLength(0);
  });

  it("handles multi-cell value toggling, given protection, and mark guards", () => {
    const puzzle = createEmptyPuzzle(6);
    puzzle.givens[0] = 2;
    let state = reducer(undefined, loadPuzzle({ puzzle, tab: "solve" }));

    state = reducer(
      state,
      inputSolveDigit({ cells: [0], digit: 4, forcedMode: "value" }),
    );
    expect(state.solveState.values[0]).toBe(0);
    expect(state.solveUndo).toHaveLength(0);

    state = reducer(
      state,
      inputSolveDigit({ cells: [1], digit: 9, forcedMode: "value" }),
    );
    expect(state.solveState.values[1]).toBe(0);

    state = reducer(
      state,
      inputSolveDigit({ cells: [1], digit: 3, forcedMode: "value" }),
    );
    state = reducer(
      state,
      inputSolveDigit({ cells: [1, 2], digit: 3, forcedMode: "value" }),
    );
    expect(state.solveState.values[1]).toBe(3);
    expect(state.solveState.values[2]).toBe(3);

    state = reducer(
      state,
      inputSolveDigit({ cells: [1, 2], digit: 3, forcedMode: "value" }),
    );
    expect(state.solveState.values[1]).toBe(0);
    expect(state.solveState.values[2]).toBe(0);

    state = reducer(
      state,
      inputSolveDigit({ cells: [1], digit: 5, forcedMode: "value" }),
    );
    state = reducer(
      state,
      inputSolveDigit({ cells: [1], digit: 2, forcedMode: "edge" }),
    );
    expect(state.solveState.edgeMarks[1]).toBe(0);
  });

  it("auto-eliminates peer pencil marks and supports undo/redo", () => {
    let state = emptyState(6, "solve");
    const target = idxOf(0, 0, 6);
    const peer = idxOf(0, 3, 6);

    state = reducer(
      state,
      inputSolveDigit({ cells: [peer], digit: 4, forcedMode: "center" }),
    );
    expect(state.solveState.centerMarks[peer] & (1 << 3)).toBeGreaterThan(0);

    state = reducer(
      state,
      inputSolveDigit({ cells: [target], digit: 4, forcedMode: "value" }),
    );
    expect(state.solveState.values[target]).toBe(4);
    expect(state.solveState.centerMarks[peer] & (1 << 3)).toBe(0);

    state = reducer(state, undoSolve());
    expect(state.solveState.values[target]).toBe(0);
    expect(state.solveState.centerMarks[peer] & (1 << 3)).toBeGreaterThan(0);

    state = reducer(state, redoSolve());
    expect(state.solveState.values[target]).toBe(4);
    expect(state.solveState.centerMarks[peer] & (1 << 3)).toBe(0);
  });

  it("caps solve undo history and respects disabled autoEliminate", () => {
    let state = emptyState(6, "solve");
    state = reducer(state, updateSettings({ autoEliminate: false }));
    state = reducer(
      state,
      inputSolveDigit({ cells: [1], digit: 4, forcedMode: "center" }),
    );
    state = reducer(
      state,
      inputSolveDigit({ cells: [0], digit: 4, forcedMode: "value" }),
    );
    expect(state.solveState.centerMarks[1] & (1 << 3)).toBeGreaterThan(0);

    for (let i = 0; i < 210; i++) {
      state = reducer(
        state,
        inputSolveDigit({
          cells: [2],
          digit: (i % 6) + 1,
          forcedMode: "value",
        }),
      );
    }
    expect(state.solveUndo.length).toBeLessThanOrEqual(200);
  });

  it("clears values, then marks, then colors in order and supports resetSolveProgress", () => {
    let state = emptyState(6, "solve");
    const cell = idxOf(1, 1, 6);
    expect(hasSolveProgress(state.solveState)).toBe(false);

    state = reducer(state, applyCellColor({ cells: [cell], colorId: 2 }));
    state = reducer(
      state,
      inputSolveDigit({ cells: [cell], digit: 3, forcedMode: "edge" }),
    );
    state = reducer(
      state,
      inputSolveDigit({ cells: [cell], digit: 5, forcedMode: "value" }),
    );
    expect(hasSolveProgress(state.solveState)).toBe(true);

    state = reducer(state, clearSolveCells({ cells: [cell] }));
    expect(state.solveState.values[cell]).toBe(0);
    expect(state.solveState.edgeMarks[cell]).not.toBe(0);
    expect(state.solveState.colors[cell]).toBe(2);

    state = reducer(state, clearSolveCells({ cells: [cell] }));
    expect(state.solveState.edgeMarks[cell]).toBe(0);
    expect(state.solveState.colors[cell]).toBe(2);

    state = reducer(state, clearSolveCells({ cells: [cell] }));
    expect(state.solveState.colors[cell]).toBe(0);

    const undoCountBeforeNoOp = state.solveUndo.length;
    state = reducer(state, clearSolveCells({ cells: [cell] }));
    expect(state.solveUndo.length).toBe(undoCountBeforeNoOp);

    state = reducer(state, applyCellColor({ cells: [cell], colorId: 3 }));
    state = reducer(state, applyCellColor({ cells: [cell], colorId: 3 }));
    expect(state.solveState.colors[cell]).toBe(0);

    state = reducer(state, applySolvedCells({ cells: [{ idx: 0, digit: 6 }] }));
    expect(state.solveState.values[0]).toBe(6);
    state = reducer(state, resetSolveProgress());
    expect(hasSolveProgress(state.solveState)).toBe(false);
    state = reducer(state, undoSolve());
    expect(state.solveState.values[0]).toBe(6);
  });

  it("toggles givens consistently across multi-cell selections and skips no-op clears", () => {
    let state = emptyState(6, "create");
    state = reducer(state, inputGivenDigit({ cells: [0], digit: 4 }));
    state = reducer(state, inputGivenDigit({ cells: [0, 1], digit: 4 }));
    expect(state.puzzle.givens[0]).toBe(4);
    expect(state.puzzle.givens[1]).toBe(4);

    state = reducer(state, inputGivenDigit({ cells: [0, 1], digit: 4 }));
    expect(state.puzzle.givens[0]).toBe(0);
    expect(state.puzzle.givens[1]).toBe(0);

    const undoLen = state.createUndo.length;
    state = reducer(state, clearGivenCells({ cells: [0, 1] }));
    expect(state.createUndo.length).toBe(undoLen);
  });

  it("resizes solveState when changing grid size and undoing/redoing across sizes", () => {
    let state = emptyState(9, "create");
    state = reducer(state, setPuzzleTitle("Resizable"));
    state = reducer(state, setPuzzleAuthor("Tester"));
    state = reducer(state, changeGridSize(6));
    expect(state.puzzle.size).toBe(6);
    expect(state.solveState.values).toHaveLength(36);
    expect(state.puzzle.title).toBe("Resizable");
    expect(state.puzzle.author).toBe("Tester");

    state = reducer(state, undoCreate());
    expect(state.puzzle.size).toBe(9);
    expect(state.solveState.values).toHaveLength(81);

    state = reducer(state, redoCreate());
    expect(state.puzzle.size).toBe(6);
    expect(state.solveState.values).toHaveLength(36);
  });

  it("restores solve progress and history when undoing/redoing clearBoard and changeGridSize", () => {
    let state = emptyState(9, "solve");
    state = reducer(
      state,
      inputSolveDigit({ cells: [0], digit: 4, forcedMode: "value" }),
    );
    state = reducer(
      state,
      inputSolveDigit({ cells: [1], digit: 7, forcedMode: "center" }),
    );
    expect(state.solveUndo).toHaveLength(2);

    // Clear board in Create, then undo and redo.
    state = reducer(state, selectTab("create"));
    state = reducer(state, clearBoard());
    expect(hasSolveProgress(state.solveState)).toBe(false);
    expect(state.solveUndo).toHaveLength(0);

    state = reducer(state, undoCreate());
    expect(state.solveState.values[0]).toBe(4);
    expect(state.solveState.centerMarks[1] & (1 << 6)).toBeGreaterThan(0);
    expect(state.solveUndo).toHaveLength(2);

    state = reducer(state, redoCreate());
    expect(hasSolveProgress(state.solveState)).toBe(false);
    state = reducer(state, undoCreate());
    expect(state.solveState.values[0]).toBe(4);

    // Resize 9x9 -> 6x6, record a 6x6 solve entry, undo resize, then undo in Solve:
    // the 6x6 solve snapshot must not overwrite the 9x9 solve state.
    state = reducer(state, changeGridSize(6));
    expect(state.solveState.values).toHaveLength(36);
    state = reducer(state, selectTab("solve"));
    state = reducer(
      state,
      inputSolveDigit({ cells: [0], digit: 2, forcedMode: "value" }),
    );
    expect(state.solveUndo).toHaveLength(1);

    state = reducer(state, selectTab("create"));
    state = reducer(state, undoCreate());
    expect(state.puzzle.size).toBe(9);
    expect(state.solveState.values).toHaveLength(81);
    expect(state.solveState.values[0]).toBe(4);

    state = reducer(state, selectTab("solve"));
    state = reducer(state, undoSolve());
    expect(state.solveState.values).toHaveLength(81);
    expect(state.solveState.centerMarks[1]).toBe(0);
    expect(state.solveState.values[0]).toBe(4);
  });

  it("handles quadruples, sandwiches, global rules, and clearBoard", () => {
    let state = emptyState(9, "create");
    state = reducer(state, setPuzzleTitle("Keep Title"));
    state = reducer(state, inputGivenDigit({ cells: [0], digit: 7 }));
    state = reducer(state, setQuadruple({ row: 1, col: 2, digits: [5, 2, 2] }));
    expect(state.puzzle.quadruples).toEqual([
      { row: 1, col: 2, digits: [2, 2, 5] },
    ]);

    state = reducer(state, setQuadruple({ row: 1, col: 2, digits: [4, 1] }));
    expect(state.puzzle.quadruples).toEqual([
      { row: 1, col: 2, digits: [1, 4] },
    ]);
    state = reducer(state, removeQuadrupleByIndex(0));
    expect(state.puzzle.quadruples).toHaveLength(0);

    state = reducer(state, setQuadruple({ row: 0, col: 0, digits: [3] }));
    state = reducer(state, removeQuadruple({ row: 0, col: 0 }));
    expect(state.puzzle.quadruples).toHaveLength(0);

    state = reducer(state, setSandwich({ axis: "row", index: 0, value: 12 }));
    state = reducer(state, setSandwich({ axis: "col", index: 1, value: 0 }));
    expect(hasBoardContent(state.puzzle)).toBe(true);
    state = reducer(state, clearAllSandwiches());
    expect(state.puzzle.sandwichRows[0]).toBeNull();
    expect(state.puzzle.sandwichCols[1]).toBeNull();

    state = reducer(state, setGlobalRule({ rule: "antiKnight", value: true }));
    expect(state.puzzle.antiKnight).toBe(true);

    state = reducer(state, clearBoard());
    expect(state.puzzle.givens[0]).toBe(0);
    expect(state.puzzle.antiKnight).toBe(false);
    expect(state.puzzle.title).toBe("Keep Title");
  });

  it("deduplicates and removes thermos, arrows, cages, and lines", () => {
    let state = emptyState(6, "create");

    state = reducer(state, addThermo([0, 1, 2]));
    state = reducer(state, addThermo([0, 1, 2]));
    expect(state.puzzle.thermos).toHaveLength(1);
    state = reducer(state, removeThermoAt(0));
    expect(state.puzzle.thermos).toHaveLength(0);
    state = reducer(state, addThermo([0, 1]));
    state = reducer(state, removeThermoByIndex(0));
    expect(state.puzzle.thermos).toHaveLength(0);

    state = reducer(state, addArrow({ circle: 0, shaft: [1, 2] }));
    state = reducer(state, addArrow({ circle: 0, shaft: [1, 2] }));
    expect(state.puzzle.arrows).toHaveLength(1);
    state = reducer(state, removeArrowAt(0));
    expect(state.puzzle.arrows).toHaveLength(0);
    state = reducer(state, addArrow({ circle: 3, shaft: [4] }));
    state = reducer(state, removeArrowByIndex(0));
    expect(state.puzzle.arrows).toHaveLength(0);

    state = reducer(state, addCage({ cells: [4, 1, 4], sum: 9 }));
    expect(state.puzzle.cages).toEqual([{ cells: [1, 4], sum: 9 }]);
    state = reducer(state, removeCageByIndex(0));
    expect(state.puzzle.cages).toHaveLength(0);

    const path = [idxOf(0, 0, 6), idxOf(0, 1, 6), idxOf(1, 1, 6)];
    state = reducer(state, addLine({ tool: "sameparity", path }));
    state = reducer(
      state,
      addLine({ tool: "sameparity", path: [...path].reverse() }),
    );
    expect(state.puzzle.sameParityLines).toHaveLength(1);
    expect(hasBoardContent(state.puzzle)).toBe(true);

    state = reducer(
      state,
      removeLineAt({ tool: "sameparity", cellIdx: idxOf(0, 1, 6) }),
    );
    expect(state.puzzle.sameParityLines).toEqual([]);
    state = reducer(state, addLine({ tool: "renban", path }));
    state = reducer(state, removeLineByIndex({ tool: "renban", index: 0 }));
    expect(state.puzzle.renbans).toEqual([]);
    expect(hasBoardContent(state.puzzle)).toBe(false);
  });

  it("detects global rules and empty full Kropki/XV modes in hasBoardContent and hasCustomPuzzleEdits", () => {
    const empty = createEmptyPuzzle(9);
    expect(hasBoardContent(empty)).toBe(false);
    expect(hasCustomPuzzleEdits(empty)).toBe(false);

    for (const sample of getSudokuSamples()) {
      expect(hasCustomPuzzleEdits(sample)).toBe(false);
    }

    expect(hasBoardContent({ ...empty, antiKnight: true })).toBe(true);
    expect(hasBoardContent({ ...empty, antiKing: true })).toBe(true);
    expect(hasBoardContent({ ...empty, nonConsecutive: true })).toBe(true);
    expect(hasBoardContent({ ...empty, kropkiMode: "full" })).toBe(true);
    expect(hasBoardContent({ ...empty, xvMode: "full" })).toBe(true);
    expect(hasBoardContent({ ...empty, kropkiMode: "partial" })).toBe(false);
    expect(hasBoardContent({ ...empty, xvMode: "partial" })).toBe(false);

    expect(hasCustomPuzzleEdits({ ...empty, antiKnight: true })).toBe(true);
    expect(hasCustomPuzzleEdits({ ...empty, title: "My Custom" })).toBe(true);
  });

  it("sanitizes solveUndo and solveRedo snapshots when new givens cover solve entries", () => {
    let state = emptyState(6, "solve");
    state = reducer(
      state,
      inputSolveDigit({ cells: [0], digit: 3, forcedMode: "value" }),
    );
    state = reducer(
      state,
      inputSolveDigit({ cells: [1], digit: 4, forcedMode: "value" }),
    );
    state = reducer(
      state,
      inputSolveDigit({ cells: [2], digit: 5, forcedMode: "center" }),
    );
    // Push one entry to solveRedo as well.
    state = reducer(state, undoSolve());
    expect(state.solveUndo.length).toBeGreaterThan(0);
    expect(state.solveRedo.length).toBeGreaterThan(0);

    // Add a given over cell 0 and cell 2 in Create, then return to Solve.
    state = reducer(state, selectTab("create"));
    state = reducer(state, inputGivenDigit({ cells: [0, 2], digit: 6 }));
    state = reducer(state, selectTab("solve"));

    expect(state.solveState.values[0]).toBe(0);
    expect(state.solveState.centerMarks[2]).toBe(0);

    // Undo and redo in Solve must not resurrect the cleared values/marks.
    state = reducer(state, undoSolve());
    expect(state.solveState.values[0]).toBe(0);
    state = reducer(state, redoSolve());
    state = reducer(state, redoSolve());
    expect(state.solveState.values[0]).toBe(0);
    expect(state.solveState.centerMarks[2]).toBe(0);
  });

  it("preserves title and author edits across Create undo and redo without flooding history", () => {
    let state = emptyState(6, "create");
    state = reducer(state, inputGivenDigit({ cells: [0], digit: 2 }));
    expect(state.createUndo).toHaveLength(1);

    state = reducer(state, undoCreate());
    expect(state.puzzle.givens[0]).toBe(0);
    expect(state.createRedo).toHaveLength(1);

    // Simulate multiple keystrokes editing title and author.
    state = reducer(state, setPuzzleTitle("M"));
    state = reducer(state, setPuzzleTitle("My"));
    state = reducer(state, setPuzzleTitle("My Puzzle"));
    state = reducer(state, setPuzzleAuthor("Alice"));
    expect(state.createUndo).toHaveLength(0);
    expect(state.createRedo).toHaveLength(1);

    state = reducer(state, redoCreate());
    expect(state.puzzle.givens[0]).toBe(2);
    expect(state.puzzle.title).toBe("My Puzzle");
    expect(state.puzzle.author).toBe("Alice");

    state = reducer(state, undoCreate());
    expect(state.puzzle.givens[0]).toBe(0);
    expect(state.puzzle.title).toBe("My Puzzle");
    expect(state.puzzle.author).toBe("Alice");
  });
});
