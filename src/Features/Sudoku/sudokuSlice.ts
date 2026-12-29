import { createSlice, current, type PayloadAction } from "@reduxjs/toolkit";
import {
  clonePuzzle,
  cloneSolveState,
  createEmptyPuzzle,
  createEmptySolveState,
  encodePuzzleToParam,
  getVisiblePeers,
  isKropkiActive,
  isXvActive,
  type GridSize,
  type KropkiMode,
  type SolveState,
  type SolvedCell,
  type SudokuPuzzle,
  type XvMode,
} from "puzzle-lib/sudoku";
import {
  DEFAULT_SUDOKU_SETTINGS,
  LINE_TOOL_META,
  type CreateTool,
  type EdgeTool,
  type EntryMode,
  type LineTool,
  type SudokuDisplaySettings,
} from "./sudokuConstants";
import { getSudokuSamples } from "./sudokuSamples";

const MAX_SOLVE_UNDO = 200;
const MAX_CREATE_UNDO = 100;

export interface CreateHistoryEntry {
  puzzle: SudokuPuzzle;
  solveSnapshot?: {
    solveState: SolveState;
    solveUndo: SolveState[];
    solveRedo: SolveState[];
  };
}

export interface SudokuState {
  selectedTab?: string;
  puzzle: SudokuPuzzle;
  solveState: SolveState;
  entryMode: EntryMode;
  createTool: CreateTool;
  highlightedDigit: number;
  settings: SudokuDisplaySettings;
  solveUndo: SolveState[];
  solveRedo: SolveState[];
  createUndo: CreateHistoryEntry[];
  createRedo: CreateHistoryEntry[];
}

export function hasBoardContent(puzzle: SudokuPuzzle): boolean {
  return (
    puzzle.givens.some((v) => v > 0) ||
    puzzle.antiKnight ||
    puzzle.antiKing ||
    puzzle.nonConsecutive ||
    isKropkiActive(puzzle) ||
    isXvActive(puzzle) ||
    puzzle.thermos.length > 0 ||
    puzzle.cages.length > 0 ||
    puzzle.arrows.length > 0 ||
    puzzle.quadruples.length > 0 ||
    puzzle.palindromes.length > 0 ||
    puzzle.parityLines.length > 0 ||
    puzzle.sameParityLines.length > 0 ||
    puzzle.germanWhispers.length > 0 ||
    puzzle.renbans.length > 0 ||
    puzzle.modularLines.length > 0 ||
    puzzle.regionSumLines.length > 0 ||
    puzzle.tenLines.length > 0 ||
    puzzle.sandwichRows.some((v) => v !== null) ||
    puzzle.sandwichCols.some((v) => v !== null)
  );
}

let sampleCanonicalSet: Set<string> | null = null;
function getSampleCanonicalSet(): Set<string> {
  if (!sampleCanonicalSet) {
    sampleCanonicalSet = new Set(
      getSudokuSamples().map((s) => encodePuzzleToParam(s)),
    );
  }
  return sampleCanonicalSet;
}

export function hasCustomPuzzleEdits(puzzle: SudokuPuzzle): boolean {
  const hasAnyContent =
    hasBoardContent(puzzle) ||
    puzzle.title.trim().length > 0 ||
    puzzle.author.trim().length > 0;
  if (!hasAnyContent) return false;
  return !getSampleCanonicalSet().has(encodePuzzleToParam(puzzle));
}

export function hasSolveProgress(solveState: SolveState): boolean {
  return (
    solveState.values.some((v) => v !== 0) ||
    solveState.centerMarks.some((v) => v !== 0) ||
    solveState.edgeMarks.some((v) => v !== 0) ||
    solveState.colors.some((v) => v !== 0)
  );
}

function pushSolveUndo(state: SudokuState): void {
  state.solveUndo.push(cloneSolveState(current(state.solveState)));
  if (state.solveUndo.length > MAX_SOLVE_UNDO) {
    state.solveUndo.shift();
  }
  state.solveRedo = [];
}

function captureSolveSnapshot(state: SudokuState) {
  return {
    solveState: cloneSolveState(current(state.solveState)),
    solveUndo: current(state.solveUndo).map(cloneSolveState),
    solveRedo: current(state.solveRedo).map(cloneSolveState),
  };
}

function pushCreateUndo(
  state: SudokuState,
  includeSolveSnapshot = false,
): void {
  const entry: CreateHistoryEntry = {
    puzzle: clonePuzzle(current(state.puzzle)),
  };
  if (includeSolveSnapshot) {
    entry.solveSnapshot = captureSolveSnapshot(state);
  }
  state.createUndo.push(entry);
  if (state.createUndo.length > MAX_CREATE_UNDO) {
    state.createUndo.shift();
  }
  state.createRedo = [];
}

function autoEliminateFromPeers(
  state: SudokuState,
  idx: number,
  digit: number,
): void {
  const bit = 1 << (digit - 1);
  const peers = getVisiblePeers(state.puzzle, idx, {
    includeKnight: true,
    includeKing: true,
    includeCages: true,
    includeRenbans: true,
  });
  for (const p of peers) {
    state.solveState.centerMarks[p] &= ~bit;
    state.solveState.edgeMarks[p] &= ~bit;
  }
}

function clearSolveEntriesUnderGivens(
  solveState: SolveState,
  givens: readonly number[],
): void {
  const n = Math.min(givens.length, solveState.values.length);
  for (let i = 0; i < n; i++) {
    if (givens[i]) {
      solveState.values[i] = 0;
      solveState.centerMarks[i] = 0;
      solveState.edgeMarks[i] = 0;
    }
  }
}

function syncSolveStateSize(state: SudokuState): void {
  const expected = state.puzzle.size * state.puzzle.size;
  if (state.solveState.values.length !== expected) {
    state.solveState = createEmptySolveState(state.puzzle.size);
    state.solveUndo = [];
    state.solveRedo = [];
  }
}

const defaultPuzzle = clonePuzzle(getSudokuSamples()[0]);

const initialState: SudokuState = {
  selectedTab: "solve",
  puzzle: defaultPuzzle,
  solveState: createEmptySolveState(defaultPuzzle.size),
  entryMode: "value",
  createTool: "given",
  highlightedDigit: 0,
  settings: { ...DEFAULT_SUDOKU_SETTINGS },
  solveUndo: [],
  solveRedo: [],
  createUndo: [],
  createRedo: [],
};

const sudokuSlice = createSlice({
  name: "sudoku",
  initialState,
  reducers: {
    selectTab(state, action: PayloadAction<string | null>) {
      const next = action.payload ?? undefined;
      state.selectedTab = next;
      if (next === "solve") {
        clearSolveEntriesUnderGivens(state.solveState, state.puzzle.givens);
        for (const snapshot of state.solveUndo) {
          clearSolveEntriesUnderGivens(snapshot, state.puzzle.givens);
        }
        for (const snapshot of state.solveRedo) {
          clearSolveEntriesUnderGivens(snapshot, state.puzzle.givens);
        }
      }
    },
    loadPuzzle(
      state,
      action: PayloadAction<{ puzzle: SudokuPuzzle; tab?: string }>,
    ) {
      const cloned = clonePuzzle(action.payload.puzzle);
      state.puzzle = cloned;
      state.solveState = createEmptySolveState(cloned.size);
      state.solveUndo = [];
      state.solveRedo = [];
      state.createUndo = [];
      state.createRedo = [];
      state.highlightedDigit = 0;
      if (action.payload.tab !== undefined) {
        state.selectedTab = action.payload.tab;
      }
    },
    setEntryMode(state, action: PayloadAction<EntryMode>) {
      state.entryMode = action.payload;
    },
    setCreateTool(state, action: PayloadAction<CreateTool>) {
      state.createTool = action.payload;
    },
    setHighlightedDigit(state, action: PayloadAction<number>) {
      state.highlightedDigit = action.payload;
    },
    updateSettings(
      state,
      action: PayloadAction<Partial<SudokuDisplaySettings>>,
    ) {
      state.settings = { ...state.settings, ...action.payload };
    },

    inputSolveDigit(
      state,
      action: PayloadAction<{
        cells: number[];
        digit: number;
        forcedMode?: EntryMode;
      }>,
    ) {
      const { cells, digit, forcedMode } = action.payload;
      if (digit < 1 || digit > state.puzzle.size) return;
      const mode = forcedMode ?? state.entryMode;
      if (mode === "color") return;
      const targets = cells.filter((idx) => !state.puzzle.givens[idx]);
      if (targets.length === 0) return;

      const bit = 1 << (digit - 1);
      if (mode === "value") {
        pushSolveUndo(state);
        const allSame = targets.every(
          (idx) => state.solveState.values[idx] === digit,
        );
        for (const idx of targets) {
          if (allSame) {
            state.solveState.values[idx] = 0;
          } else {
            state.solveState.values[idx] = digit;
            if (state.settings.autoEliminate) {
              autoEliminateFromPeers(state, idx, digit);
            }
          }
        }
      } else {
        const emptyTargets = targets.filter(
          (idx) => !state.solveState.values[idx],
        );
        if (emptyTargets.length === 0) return;
        pushSolveUndo(state);
        const marks =
          mode === "center"
            ? state.solveState.centerMarks
            : state.solveState.edgeMarks;
        const allHave = emptyTargets.every((idx) => (marks[idx] & bit) !== 0);
        for (const idx of emptyTargets) {
          if (allHave) marks[idx] &= ~bit;
          else marks[idx] |= bit;
        }
      }
    },
    applyCellColor(
      state,
      action: PayloadAction<{ cells: number[]; colorId: number }>,
    ) {
      const { cells, colorId } = action.payload;
      if (cells.length === 0) return;
      pushSolveUndo(state);
      const allSame =
        colorId !== 0 &&
        cells.every((idx) => state.solveState.colors[idx] === colorId);
      for (const idx of cells) {
        state.solveState.colors[idx] = allSame ? 0 : colorId;
      }
    },
    clearSolveCells(state, action: PayloadAction<{ cells: number[] }>) {
      const targets = action.payload.cells;
      if (targets.length === 0) return;
      const unlocked = targets.filter((idx) => !state.puzzle.givens[idx]);

      const hasVal = unlocked.some((idx) => state.solveState.values[idx] !== 0);
      const hasMarks = unlocked.some(
        (idx) =>
          state.solveState.centerMarks[idx] !== 0 ||
          state.solveState.edgeMarks[idx] !== 0,
      );
      const hasColor = targets.some(
        (idx) => state.solveState.colors[idx] !== 0,
      );

      if (!hasVal && !hasMarks && !hasColor) return;
      pushSolveUndo(state);

      if (hasVal) {
        for (const idx of unlocked) state.solveState.values[idx] = 0;
      } else if (hasMarks) {
        for (const idx of unlocked) {
          state.solveState.centerMarks[idx] = 0;
          state.solveState.edgeMarks[idx] = 0;
        }
      } else if (hasColor) {
        for (const idx of targets) state.solveState.colors[idx] = 0;
      }
    },
    applySolvedCells(state, action: PayloadAction<{ cells: SolvedCell[] }>) {
      const applicable = action.payload.cells.filter(
        ({ idx }) => !state.puzzle.givens[idx],
      );
      if (applicable.length === 0) return;
      pushSolveUndo(state);
      for (const { idx, digit } of applicable) {
        state.solveState.values[idx] = digit;
        if (state.settings.autoEliminate) {
          autoEliminateFromPeers(state, idx, digit);
        }
      }
    },
    resetSolveProgress(state) {
      if (!hasSolveProgress(state.solveState)) return;
      pushSolveUndo(state);
      state.solveState = createEmptySolveState(state.puzzle.size);
    },
    undoSolve(state) {
      const prev = state.solveUndo.pop();
      if (!prev) return;
      state.solveRedo.push(cloneSolveState(current(state.solveState)));
      state.solveState = prev;
    },
    redoSolve(state) {
      const next = state.solveRedo.pop();
      if (!next) return;
      state.solveUndo.push(cloneSolveState(current(state.solveState)));
      state.solveState = next;
    },

    setPuzzleTitle(state, action: PayloadAction<string>) {
      state.puzzle.title = action.payload;
    },
    setPuzzleAuthor(state, action: PayloadAction<string>) {
      state.puzzle.author = action.payload;
    },
    changeGridSize(state, action: PayloadAction<GridSize>) {
      const newSize = action.payload;
      if (state.puzzle.size === newSize) return;
      pushCreateUndo(state, true);
      const { title, author } = state.puzzle;
      state.puzzle = createEmptyPuzzle(newSize);
      state.puzzle.title = title;
      state.puzzle.author = author;
      state.solveState = createEmptySolveState(newSize);
      state.solveUndo = [];
      state.solveRedo = [];
      state.highlightedDigit = 0;
    },
    clearBoard(state) {
      pushCreateUndo(state, true);
      const { title, author, size } = state.puzzle;
      state.puzzle = createEmptyPuzzle(size);
      state.puzzle.title = title;
      state.puzzle.author = author;
      state.solveState = createEmptySolveState(size);
      state.solveUndo = [];
      state.solveRedo = [];
      state.highlightedDigit = 0;
    },
    inputGivenDigit(
      state,
      action: PayloadAction<{ cells: number[]; digit: number }>,
    ) {
      const { cells, digit } = action.payload;
      if (cells.length === 0 || digit < 1 || digit > state.puzzle.size) return;
      pushCreateUndo(state);
      const allSame = cells.every((idx) => state.puzzle.givens[idx] === digit);
      for (const idx of cells) {
        state.puzzle.givens[idx] = allSame ? 0 : digit;
      }
    },
    clearGivenCells(state, action: PayloadAction<{ cells: number[] }>) {
      const { cells } = action.payload;
      if (cells.every((idx) => state.puzzle.givens[idx] === 0)) return;
      pushCreateUndo(state);
      for (const idx of cells) {
        state.puzzle.givens[idx] = 0;
      }
    },
    addThermo(state, action: PayloadAction<number[]>) {
      const path = action.payload;
      const key = path.join(",");
      if (state.puzzle.thermos.some((t) => t.join(",") === key)) return;
      pushCreateUndo(state);
      state.puzzle.thermos.push(path.slice());
    },
    removeThermoAt(state, action: PayloadAction<number>) {
      const idx = state.puzzle.thermos.findIndex(
        (t) => t[0] === action.payload,
      );
      if (idx === -1) return;
      pushCreateUndo(state);
      state.puzzle.thermos.splice(idx, 1);
    },
    removeThermoByIndex(state, action: PayloadAction<number>) {
      if (action.payload < 0 || action.payload >= state.puzzle.thermos.length) {
        return;
      }
      pushCreateUndo(state);
      state.puzzle.thermos.splice(action.payload, 1);
    },
    addArrow(
      state,
      action: PayloadAction<{ circle: number; shaft: number[] }>,
    ) {
      const { circle, shaft } = action.payload;
      const key = `${circle}:${shaft.join(",")}`;
      if (
        state.puzzle.arrows.some(
          (a) => `${a.circle}:${a.shaft.join(",")}` === key,
        )
      ) {
        return;
      }
      pushCreateUndo(state);
      state.puzzle.arrows.push({
        circle,
        shaft: shaft.slice(),
      });
    },
    removeArrowAt(state, action: PayloadAction<number>) {
      const idx = state.puzzle.arrows.findIndex(
        (a) => a.circle === action.payload,
      );
      if (idx === -1) return;
      pushCreateUndo(state);
      state.puzzle.arrows.splice(idx, 1);
    },
    removeArrowByIndex(state, action: PayloadAction<number>) {
      if (action.payload < 0 || action.payload >= state.puzzle.arrows.length) {
        return;
      }
      pushCreateUndo(state);
      state.puzzle.arrows.splice(action.payload, 1);
    },
    addCage(
      state,
      action: PayloadAction<{ cells: number[]; sum: number | null }>,
    ) {
      if (action.payload.cells.length === 0) return;
      pushCreateUndo(state);
      state.puzzle.cages.push({
        cells: Array.from(new Set(action.payload.cells)).sort((a, b) => a - b),
        sum: action.payload.sum,
      });
    },
    removeCageByIndex(state, action: PayloadAction<number>) {
      if (action.payload < 0 || action.payload >= state.puzzle.cages.length) {
        return;
      }
      pushCreateUndo(state);
      state.puzzle.cages.splice(action.payload, 1);
    },
    addLine(state, action: PayloadAction<{ tool: LineTool; path: number[] }>) {
      const meta = LINE_TOOL_META[action.payload.tool];
      const list = state.puzzle[meta.prop];
      const path = action.payload.path;
      const key = path.join(",");
      const revKey = [...path].reverse().join(",");
      if (list.some((l) => l.join(",") === key || l.join(",") === revKey)) {
        return;
      }
      pushCreateUndo(state);
      list.push(path.slice());
    },
    removeLineAt(
      state,
      action: PayloadAction<{ tool: LineTool; cellIdx: number }>,
    ) {
      const meta = LINE_TOOL_META[action.payload.tool];
      const list = state.puzzle[meta.prop];
      let idx = list.findIndex(
        (l) =>
          l[0] === action.payload.cellIdx ||
          l[l.length - 1] === action.payload.cellIdx,
      );
      if (idx === -1) {
        idx = list.findIndex((l) => l.includes(action.payload.cellIdx));
      }
      if (idx === -1) return;
      pushCreateUndo(state);
      list.splice(idx, 1);
    },
    removeLineByIndex(
      state,
      action: PayloadAction<{ tool: LineTool; index: number }>,
    ) {
      const meta = LINE_TOOL_META[action.payload.tool];
      const list = state.puzzle[meta.prop];
      if (action.payload.index < 0 || action.payload.index >= list.length) {
        return;
      }
      pushCreateUndo(state);
      list.splice(action.payload.index, 1);
    },
    toggleEdgeConstraint(
      state,
      action: PayloadAction<{ edgeKey: string; tool: EdgeTool }>,
    ) {
      const { edgeKey, tool } = action.payload;
      pushCreateUndo(state);
      if (tool === "kropki-w" || tool === "kropki-b") {
        const val = tool === "kropki-w" ? "W" : "B";
        if (state.puzzle.kropki[edgeKey] === val) {
          delete state.puzzle.kropki[edgeKey];
        } else {
          state.puzzle.kropki[edgeKey] = val;
          if (state.puzzle.kropkiMode === "none") {
            state.puzzle.kropkiMode = "partial";
          }
        }
      } else {
        const val = tool === "xv-x" ? "X" : "V";
        if (state.puzzle.xv[edgeKey] === val) {
          delete state.puzzle.xv[edgeKey];
        } else {
          state.puzzle.xv[edgeKey] = val;
          if (state.puzzle.xvMode === "none") {
            state.puzzle.xvMode = "partial";
          }
        }
      }
    },
    clearKropki(state) {
      if (
        Object.keys(state.puzzle.kropki).length === 0 &&
        state.puzzle.kropkiMode !== "partial"
      ) {
        return;
      }
      pushCreateUndo(state);
      state.puzzle.kropki = {};
      if (state.puzzle.kropkiMode === "partial") {
        state.puzzle.kropkiMode = "none";
      }
    },
    clearXv(state) {
      if (
        Object.keys(state.puzzle.xv).length === 0 &&
        state.puzzle.xvMode !== "partial"
      ) {
        return;
      }
      pushCreateUndo(state);
      state.puzzle.xv = {};
      if (state.puzzle.xvMode === "partial") {
        state.puzzle.xvMode = "none";
      }
    },
    setQuadruple(
      state,
      action: PayloadAction<{ row: number; col: number; digits: number[] }>,
    ) {
      const { row, col, digits } = action.payload;
      pushCreateUndo(state);
      const sorted = digits.slice().sort((a, b) => a - b);
      const existingIdx = state.puzzle.quadruples.findIndex(
        (q) => q.row === row && q.col === col,
      );
      if (existingIdx !== -1) {
        state.puzzle.quadruples[existingIdx].digits = sorted;
      } else {
        state.puzzle.quadruples.push({ row, col, digits: sorted });
      }
    },
    removeQuadruple(
      state,
      action: PayloadAction<{ row: number; col: number }>,
    ) {
      const existingIdx = state.puzzle.quadruples.findIndex(
        (q) => q.row === action.payload.row && q.col === action.payload.col,
      );
      if (existingIdx === -1) return;
      pushCreateUndo(state);
      state.puzzle.quadruples.splice(existingIdx, 1);
    },
    removeQuadrupleByIndex(state, action: PayloadAction<number>) {
      if (
        action.payload < 0 ||
        action.payload >= state.puzzle.quadruples.length
      ) {
        return;
      }
      pushCreateUndo(state);
      state.puzzle.quadruples.splice(action.payload, 1);
    },
    setSandwich(
      state,
      action: PayloadAction<{
        axis: "row" | "col";
        index: number;
        value: number | null;
      }>,
    ) {
      const { axis, index, value } = action.payload;
      pushCreateUndo(state);
      if (axis === "row") {
        state.puzzle.sandwichRows[index] = value;
      } else {
        state.puzzle.sandwichCols[index] = value;
      }
    },
    clearAllSandwiches(state) {
      const hasAny =
        state.puzzle.sandwichRows.some((v) => v !== null) ||
        state.puzzle.sandwichCols.some((v) => v !== null);
      if (!hasAny) return;
      pushCreateUndo(state);
      state.puzzle.sandwichRows.fill(null);
      state.puzzle.sandwichCols.fill(null);
    },
    setGlobalRule(
      state,
      action: PayloadAction<{
        rule: "antiKnight" | "antiKing" | "nonConsecutive";
        value: boolean;
      }>,
    ) {
      pushCreateUndo(state);
      state.puzzle[action.payload.rule] = action.payload.value;
    },
    setKropkiMode(state, action: PayloadAction<KropkiMode>) {
      if (state.puzzle.kropkiMode === action.payload) return;
      pushCreateUndo(state);
      state.puzzle.kropkiMode = action.payload;
      if (action.payload === "none") {
        state.puzzle.kropki = {};
      }
    },
    setXvMode(state, action: PayloadAction<XvMode>) {
      if (state.puzzle.xvMode === action.payload) return;
      pushCreateUndo(state);
      state.puzzle.xvMode = action.payload;
      if (action.payload === "none") {
        state.puzzle.xv = {};
      }
    },
    undoCreate(state) {
      const prev = state.createUndo.pop();
      if (!prev) return;
      // Preserve title/author across board undo/redo (matching clearBoard and
      // changeGridSize) so metadata edits are neither overwritten by stale
      // snapshots nor pushed per keystroke onto createUndo.
      const { title, author } = state.puzzle;
      const redoEntry: CreateHistoryEntry = {
        puzzle: clonePuzzle(current(state.puzzle)),
      };
      if (prev.solveSnapshot) {
        redoEntry.solveSnapshot = captureSolveSnapshot(state);
      }
      state.createRedo.push(redoEntry);
      state.puzzle = prev.puzzle;
      state.puzzle.title = title;
      state.puzzle.author = author;
      if (prev.solveSnapshot) {
        state.solveState = prev.solveSnapshot.solveState;
        state.solveUndo = prev.solveSnapshot.solveUndo;
        state.solveRedo = prev.solveSnapshot.solveRedo;
      }
      syncSolveStateSize(state);
    },
    redoCreate(state) {
      const next = state.createRedo.pop();
      if (!next) return;
      const { title, author } = state.puzzle;
      const undoEntry: CreateHistoryEntry = {
        puzzle: clonePuzzle(current(state.puzzle)),
      };
      if (next.solveSnapshot) {
        undoEntry.solveSnapshot = captureSolveSnapshot(state);
      }
      state.createUndo.push(undoEntry);
      state.puzzle = next.puzzle;
      state.puzzle.title = title;
      state.puzzle.author = author;
      if (next.solveSnapshot) {
        state.solveState = next.solveSnapshot.solveState;
        state.solveUndo = next.solveSnapshot.solveUndo;
        state.solveRedo = next.solveSnapshot.solveRedo;
      }
      syncSolveStateSize(state);
    },
  },
});

export const {
  selectTab,
  loadPuzzle,
  setEntryMode,
  setCreateTool,
  setHighlightedDigit,
  updateSettings,
  inputSolveDigit,
  applyCellColor,
  clearSolveCells,
  applySolvedCells,
  resetSolveProgress,
  undoSolve,
  redoSolve,
  setPuzzleTitle,
  setPuzzleAuthor,
  changeGridSize,
  clearBoard,
  inputGivenDigit,
  clearGivenCells,
  addThermo,
  removeThermoAt,
  removeThermoByIndex,
  addArrow,
  removeArrowAt,
  removeArrowByIndex,
  addCage,
  removeCageByIndex,
  addLine,
  removeLineAt,
  removeLineByIndex,
  toggleEdgeConstraint,
  clearKropki,
  clearXv,
  setQuadruple,
  removeQuadruple,
  removeQuadrupleByIndex,
  setSandwich,
  clearAllSandwiches,
  setGlobalRule,
  setKropkiMode,
  setXvMode,
  undoCreate,
  redoCreate,
} = sudokuSlice.actions;

export default sudokuSlice.reducer;
