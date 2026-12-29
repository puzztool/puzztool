import { useCallback, useEffect, useRef } from "react";
import { useDispatch } from "react-redux";
import { idxOf, rcOf, type GridSize } from "puzzle-lib/sudoku";
import { SUDOKU_COLOR_PALETTE, type EntryMode } from "./sudokuConstants";
import {
  redoCreate,
  redoSolve,
  setEntryMode,
  setHighlightedDigit,
  undoCreate,
  undoSolve,
} from "./sudokuSlice";

const ARROW_DELTAS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

interface UseSudokuKeyboardOptions {
  disabled: boolean;
  mode: "solve" | "create";
  size: GridSize;
  entryMode: EntryMode;
  selectedCells: Set<number>;
  cursorCell: number | null;
  hasHint: boolean;
  onDismissHint: () => void;
  onClearSelection: () => void;
  onMoveCursor: (nextIdx: number, extend: boolean) => void;
  onClearSelected: () => void;
  onApplyColor: (digit: number) => void;
  onInputDigit: (digit: number, forcedMode?: EntryMode) => void;
}

export function useSudokuKeyboard(options: UseSudokuKeyboardOptions): void {
  const dispatch = useDispatch();
  const {
    disabled,
    mode,
    size,
    entryMode,
    selectedCells,
    cursorCell,
    hasHint,
    onDismissHint,
    onClearSelection,
    onMoveCursor,
    onClearSelected,
    onApplyColor,
    onInputDigit,
  } = options;

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (disabled || document.querySelector('[aria-modal="true"]') !== null) {
        return;
      }
      const target = e.target;
      if (target instanceof Element) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          (target instanceof HTMLElement && target.isContentEditable) ||
          target.closest('[role="menu"]') !== null ||
          target.closest('[role="tab"], [role="tablist"]') !== null
        ) {
          return;
        }
      }

      if (e.key === "Escape") {
        if (hasHint) {
          onDismissHint();
          return;
        }
        onClearSelection();
        dispatch(setHighlightedDigit(0));
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (mode === "solve") {
          dispatch(e.shiftKey ? redoSolve() : undoSolve());
          onDismissHint();
        } else {
          dispatch(e.shiftKey ? redoCreate() : undoCreate());
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        if (mode === "solve") {
          dispatch(redoSolve());
          onDismissHint();
        } else {
          dispatch(redoCreate());
        }
        return;
      }

      const delta = ARROW_DELTAS[e.key];
      if (delta && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (selectedCells.size === 0) {
          onMoveCursor(0, false);
          return;
        }
        const [dr, dc] = delta;
        const anchor =
          cursorCell !== null && cursorCell < size * size
            ? cursorCell
            : [...selectedCells][selectedCells.size - 1];
        const { row, col } = rcOf(anchor, size);
        const nr = (row + dr + size) % size;
        const nc = (col + dc + size) % size;
        onMoveCursor(idxOf(nr, nc, size), e.shiftKey);
        return;
      }

      if (
        (e.key === "Backspace" || e.key === "Delete" || e.key === "0") &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        onClearSelected();
        return;
      }

      if (!e.metaKey) {
        let digit = 0;
        if (e.code && /^Digit[1-9]$/.test(e.code)) {
          digit = Number(e.code.slice(5));
        } else if (e.code && /^Numpad[1-9]$/.test(e.code)) {
          digit = Number(e.code.slice(6));
        } else if (/^[1-9]$/.test(e.key)) {
          digit = Number(e.key);
        }
        if (
          mode === "solve" &&
          entryMode === "color" &&
          !e.shiftKey &&
          !e.ctrlKey &&
          !e.altKey &&
          digit >= 1 &&
          digit < SUDOKU_COLOR_PALETTE.length
        ) {
          e.preventDefault();
          onApplyColor(digit);
          return;
        }
        if (digit >= 1 && digit <= size) {
          e.preventDefault();
          if (mode === "solve") {
            let forced: EntryMode | undefined;
            if (e.ctrlKey || e.altKey) forced = "center";
            else if (e.shiftKey) forced = "edge";
            onInputDigit(digit, forced);
          } else {
            onInputDigit(digit);
          }
          return;
        }
      }

      if (mode === "solve" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === "z") dispatch(setEntryMode("value"));
        else if (k === "x") dispatch(setEntryMode("edge"));
        else if (k === "c") dispatch(setEntryMode("center"));
        else if (k === "v") dispatch(setEntryMode("color"));
      }
    },
    [
      cursorCell,
      disabled,
      dispatch,
      entryMode,
      hasHint,
      mode,
      onApplyColor,
      onClearSelected,
      onClearSelection,
      onDismissHint,
      onInputDigit,
      onMoveCursor,
      selectedCells,
      size,
    ],
  );

  // Bind the window listener once and route through a ref to avoid
  // removing/re-adding the listener on every cell selection change.
  const keyDownRef = useRef(handleKeyDown);
  useEffect(() => {
    keyDownRef.current = handleKeyDown;
  }, [handleKeyDown]);

  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyDownRef.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
