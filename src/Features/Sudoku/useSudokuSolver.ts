import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import type {
  HintResult,
  SolveProvableResult,
  SolveState,
  SudokuPuzzle,
} from "puzzle-lib/sudoku";
import { applySolvedCells } from "./sudokuSlice";
import {
  isSolverAbortError,
  runGetNextMoveAsync,
  runSolveProvableAsync,
  terminateSolverWorker,
} from "./sudokuSolverClient";

interface UseSudokuSolverOptions {
  puzzle: SudokuPuzzle;
  solveState: SolveState;
  board: number[];
  mode: "solve" | "create";
  onSelectHintTarget: (cellIdx: number) => void;
  onStatusNotice: (notice: string) => void;
}

export function useSudokuSolver({
  puzzle,
  solveState,
  board,
  mode,
  onSelectHintTarget,
  onStatusNotice,
}: UseSudokuSolverOptions) {
  const dispatch = useDispatch();
  const [hintState, setHintState] = useState<{
    mode: "solve" | "create";
    puzzle: SudokuPuzzle;
    hint: HintResult;
  } | null>(null);
  const [verifyState, setVerifyState] = useState<{
    puzzle: SudokuPuzzle;
    result: SolveProvableResult;
  } | null>(null);
  const [solvingContext, setSolvingContext] = useState<{
    puzzle: SudokuPuzzle;
    solveState: SolveState;
    mode: "solve" | "create";
  } | null>(null);
  const [verifyingContext, setVerifyingContext] = useState<{
    puzzle: SudokuPuzzle;
    mode: "solve" | "create";
  } | null>(null);
  const requestIdsRef = useRef({ solve: 0, verify: 0 });
  const solveAbortRef = useRef<AbortController | null>(null);
  const verifyAbortRef = useRef<AbortController | null>(null);

  const hint =
    hintState && hintState.mode === mode && hintState.puzzle === puzzle
      ? hintState.hint
      : null;
  const verifyResult =
    mode === "create" && verifyState && verifyState.puzzle === puzzle
      ? verifyState.result
      : null;
  const isSolving =
    solvingContext !== null &&
    solvingContext.puzzle === puzzle &&
    solvingContext.solveState === solveState &&
    solvingContext.mode === mode;
  const isVerifying =
    verifyingContext !== null &&
    verifyingContext.puzzle === puzzle &&
    verifyingContext.mode === mode;

  const setHint = useCallback(
    (nextHint: HintResult | null) => {
      setHintState(nextHint ? { mode, puzzle, hint: nextHint } : null);
    },
    [mode, puzzle],
  );

  // Invalidate and abort in-flight worker requests whenever the underlying
  // board/tab changes or on unmount so stale solver results never mutate a
  // newer puzzle state or burn CPU in the background.
  useEffect(() => {
    requestIdsRef.current.solve++;
    solveAbortRef.current?.abort();
    solveAbortRef.current = null;
  }, [puzzle, solveState, mode]);

  useEffect(() => {
    requestIdsRef.current.verify++;
    verifyAbortRef.current?.abort();
    verifyAbortRef.current = null;
  }, [puzzle, mode]);

  useEffect(() => {
    const ids = requestIdsRef.current;
    return () => {
      ids.solve++;
      ids.verify++;
      solveAbortRef.current?.abort();
      solveAbortRef.current = null;
      verifyAbortRef.current?.abort();
      verifyAbortRef.current = null;
      terminateSolverWorker();
    };
  }, []);

  const clearSolverOverlays = useCallback(() => {
    setHintState(null);
    setVerifyState(null);
  }, []);

  const handleNextMove = useCallback(async () => {
    solveAbortRef.current?.abort();
    const controller = new AbortController();
    solveAbortRef.current = controller;
    const reqId = ++requestIdsRef.current.solve;
    setSolvingContext({ puzzle, solveState, mode });
    try {
      const result = await runGetNextMoveAsync(
        puzzle,
        board,
        controller.signal,
      );
      if (controller.signal.aborted || reqId !== requestIdsRef.current.solve) {
        return;
      }
      setHintState({ mode: "solve", puzzle, hint: result });
      if (result.targetCell !== null) {
        onSelectHintTarget(result.targetCell);
      }
    } catch (err) {
      if (
        controller.signal.aborted ||
        isSolverAbortError(err) ||
        reqId !== requestIdsRef.current.solve
      ) {
        return;
      }
      onStatusNotice("Could not compute a hint due to a solver error.");
    } finally {
      if (solveAbortRef.current === controller) {
        solveAbortRef.current = null;
      }
      if (reqId === requestIdsRef.current.solve) {
        setSolvingContext(null);
      }
    }
  }, [puzzle, solveState, mode, board, onSelectHintTarget, onStatusNotice]);

  const handleApplyHint = useCallback(() => {
    if (
      !hint ||
      hint.type !== "move" ||
      hint.targetCell === null ||
      hint.digit === null
    ) {
      return;
    }
    if (puzzle.givens[hint.targetCell]) return;
    dispatch(
      applySolvedCells({
        cells: [{ idx: hint.targetCell, digit: hint.digit }],
      }),
    );
    setHintState(null);
  }, [dispatch, hint, puzzle.givens]);

  const handleSolveProvable = useCallback(async () => {
    solveAbortRef.current?.abort();
    const controller = new AbortController();
    solveAbortRef.current = controller;
    const reqId = ++requestIdsRef.current.solve;
    setSolvingContext({ puzzle, solveState, mode });
    try {
      const res = await runSolveProvableAsync(
        puzzle,
        board,
        undefined,
        controller.signal,
      );
      if (controller.signal.aborted || reqId !== requestIdsRef.current.solve) {
        return;
      }
      if (res.status === "conflict" || res.status === "unsolvable") {
        setHintState({
          mode: "solve",
          puzzle,
          hint: {
            type: res.status,
            title:
              res.status === "conflict"
                ? "Conflict Detected"
                : "No Valid Solution",
            explanation: res.message ?? "Unable to solve from current state.",
            targetCell: null,
            digit: null,
            highlightCells: res.conflicts
              ? Array.from(res.conflicts.conflictCells)
              : [],
          },
        });
        return;
      }
      if (res.status === "already_solved") {
        onStatusNotice("Puzzle is already solved!");
        return;
      }
      if (res.solvedCells.length === 0) {
        setHintState({
          mode: "solve",
          puzzle,
          hint: {
            type: "ambiguous",
            title: "No Additional Cells Provable",
            explanation: res.timedOut
              ? "Search limit reached without proving additional forced cells."
              : `All ${res.ambiguousCount} remaining empty cell(s) have multiple valid solutions, so none were filled.`,
            targetCell: null,
            digit: null,
            highlightCells: [],
          },
        });
        return;
      }
      dispatch(applySolvedCells({ cells: res.solvedCells }));
      if (res.ambiguousCount > 0) {
        const uncheckedNote =
          res.timedOut && (res.uncheckedCount ?? 0) > 0
            ? ` Search limit reached with ${res.uncheckedCount} additional cell(s) unchecked.`
            : "";
        setHintState({
          mode: "solve",
          puzzle,
          hint: {
            type: "ambiguous",
            title: `Filled ${res.solvedCells.length} Provable Cell${res.solvedCells.length === 1 ? "" : "s"}`,
            explanation: `Left ${res.ambiguousCount} cell${res.ambiguousCount === 1 ? "" : "s"} blank because multiple valid solutions exist and those values cannot be logically proven.${uncheckedNote}`,
            targetCell: null,
            digit: null,
            highlightCells: res.ambiguousCells ?? [],
          },
        });
      } else if (res.timedOut) {
        const unchecked = res.uncheckedCount ?? 0;
        setHintState({
          mode: "solve",
          puzzle,
          hint: {
            type: "ambiguous",
            title: `Filled ${res.solvedCells.length} Provable Cell${res.solvedCells.length === 1 ? "" : "s"}`,
            explanation: `Search limit reached before checking ${unchecked} remaining empty cell${unchecked === 1 ? "" : "s"}.`,
            targetCell: null,
            digit: null,
            highlightCells: res.uncheckedCells ?? [],
          },
        });
      } else {
        setHintState(null);
        onStatusNotice(
          `Solved all ${res.solvedCells.length} logically forced cells!`,
        );
      }
    } catch (err) {
      if (
        controller.signal.aborted ||
        isSolverAbortError(err) ||
        reqId !== requestIdsRef.current.solve
      ) {
        return;
      }
      onStatusNotice("Could not solve puzzle due to a solver error.");
    } finally {
      if (solveAbortRef.current === controller) {
        solveAbortRef.current = null;
      }
      if (reqId === requestIdsRef.current.solve) {
        setSolvingContext(null);
      }
    }
  }, [dispatch, puzzle, solveState, mode, board, onStatusNotice]);

  const handleVerify = useCallback(async () => {
    verifyAbortRef.current?.abort();
    const controller = new AbortController();
    verifyAbortRef.current = controller;
    const reqId = ++requestIdsRef.current.verify;
    const targetPuzzle = puzzle;
    setVerifyingContext({ puzzle: targetPuzzle, mode });
    try {
      const res = await runSolveProvableAsync(
        targetPuzzle,
        targetPuzzle.givens.slice(),
        undefined,
        controller.signal,
      );
      if (controller.signal.aborted || reqId !== requestIdsRef.current.verify) {
        return;
      }
      setVerifyState({ puzzle: targetPuzzle, result: res });
    } catch (err) {
      if (
        controller.signal.aborted ||
        isSolverAbortError(err) ||
        reqId !== requestIdsRef.current.verify
      ) {
        return;
      }
      onStatusNotice("Could not verify solvability due to a solver error.");
    } finally {
      if (verifyAbortRef.current === controller) {
        verifyAbortRef.current = null;
      }
      if (reqId === requestIdsRef.current.verify) {
        setVerifyingContext(null);
      }
    }
  }, [puzzle, mode, onStatusNotice]);

  return {
    hint,
    setHint,
    verifyResult,
    isSolving,
    isVerifying,
    clearSolverOverlays,
    handleNextMove,
    handleApplyHint,
    handleSolveProvable,
    handleVerify,
  };
}
