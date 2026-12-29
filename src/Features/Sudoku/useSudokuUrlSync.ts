import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useClipboard } from "@mantine/hooks";
import { useDispatch } from "react-redux";
import { useSearchParams } from "react-router-dom";
import {
  decodePuzzleFromParam,
  encodePuzzleToParam,
  type SolveState,
  type SudokuPuzzle,
} from "puzzle-lib/sudoku";
import {
  hasCustomPuzzleEdits,
  hasSolveProgress,
  loadPuzzle,
} from "./sudokuSlice";

// Cap URL parameter length before decoding to guard against memory exhaustion.
export const MAX_PUZZLE_PARAM_LENGTH = 8192;

interface UseSudokuUrlSyncOptions {
  puzzle: SudokuPuzzle;
  solveState: SolveState;
  onPuzzleLoaded: (notice: string) => void;
}

export function useSudokuUrlSync({
  puzzle,
  solveState,
  onPuzzleLoaded,
}: UseSudokuUrlSyncOptions) {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const clipboard = useClipboard({ timeout: 2200 });

  const urlParam = searchParams.get("puzzle");
  const [dismissedErrorParam, setDismissedErrorParam] = useState<string | null>(
    null,
  );

  // Track the last handled ?puzzle= value so our own handleShare URL update
  // does not trigger redundant re-hydration, and track its canonical encoding
  // so subsequent puzzle edits clear the stale query parameter.
  const lastHandledParamRef = useRef<string | null>(null);
  const urlCanonicalRef = useRef<string | null>(null);
  // Wait until Redux state reflects the hydrated URL puzzle before treating a
  // puzzle mismatch as a user edit that invalidates ?puzzle=.
  const hasSyncedUrlPuzzleRef = useRef(false);
  const solveStateRef = useRef(solveState);
  const puzzleRef = useRef(puzzle);
  const onPuzzleLoadedRef = useRef(onPuzzleLoaded);

  const decodedUrl = useMemo(() => {
    if (!urlParam) return { kind: "empty" as const };
    if (urlParam.length > MAX_PUZZLE_PARAM_LENGTH) {
      return {
        kind: "error" as const,
        message: "The shared puzzle link exceeds the maximum supported size.",
      };
    }
    try {
      const incoming = decodePuzzleFromParam(urlParam);
      return {
        kind: "ok" as const,
        puzzle: incoming,
        canonical: encodePuzzleToParam(incoming),
      };
    } catch {
      return {
        kind: "error" as const,
        message: "The shared puzzle link is invalid or corrupted.",
      };
    }
  }, [urlParam]);

  const currentCanonical = useMemo(() => encodePuzzleToParam(puzzle), [puzzle]);

  const urlError =
    decodedUrl.kind === "error" && dismissedErrorParam !== urlParam
      ? decodedUrl.message
      : null;

  // Keep the prompt visible for any URL-vs-board mismatch even if the user
  // later clears their solve progress, since the auto-load effect only runs once per URL.
  const pendingSharedPuzzle =
    decodedUrl.kind === "ok" && decodedUrl.canonical !== currentCanonical
      ? decodedUrl.puzzle
      : null;

  useEffect(() => {
    solveStateRef.current = solveState;
    puzzleRef.current = puzzle;
    onPuzzleLoadedRef.current = onPuzzleLoaded;
  }, [puzzle, solveState, onPuzzleLoaded]);

  useEffect(() => {
    if (!urlParam) {
      lastHandledParamRef.current = null;
      urlCanonicalRef.current = null;
      hasSyncedUrlPuzzleRef.current = false;
      return;
    }
    if (lastHandledParamRef.current === urlParam) return;
    lastHandledParamRef.current = urlParam;
    urlCanonicalRef.current = null;
    hasSyncedUrlPuzzleRef.current = false;

    if (decodedUrl.kind !== "ok") return;

    // Compare canonical re-encodings rather than raw query strings so padding
    // or compression-flag differences do not prompt a duplicate reload.
    const currentEncoded = encodePuzzleToParam(puzzleRef.current);
    if (currentEncoded === decodedUrl.canonical) {
      urlCanonicalRef.current = decodedUrl.canonical;
      hasSyncedUrlPuzzleRef.current = true;
      return;
    }
    if (
      !hasSolveProgress(solveStateRef.current) &&
      !hasCustomPuzzleEdits(puzzleRef.current)
    ) {
      urlCanonicalRef.current = decodedUrl.canonical;
      hasSyncedUrlPuzzleRef.current = false;
      dispatch(loadPuzzle({ puzzle: decodedUrl.puzzle, tab: "solve" }));
      onPuzzleLoadedRef.current("Loaded shared puzzle from URL.");
    }
  }, [urlParam, decodedUrl, dispatch]);

  useEffect(() => {
    if (!searchParams.has("puzzle") || urlCanonicalRef.current === null) return;
    if (currentCanonical === urlCanonicalRef.current) {
      hasSyncedUrlPuzzleRef.current = true;
      return;
    }
    if (!hasSyncedUrlPuzzleRef.current) return;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("puzzle");
    setSearchParams(nextParams, { replace: true });
    lastHandledParamRef.current = null;
    urlCanonicalRef.current = null;
    hasSyncedUrlPuzzleRef.current = false;
  }, [currentCanonical, searchParams, setSearchParams]);

  const clearPuzzleUrlParam = useCallback(() => {
    if (searchParams.has("puzzle")) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("puzzle");
      setSearchParams(nextParams, { replace: true });
      lastHandledParamRef.current = null;
      urlCanonicalRef.current = null;
      hasSyncedUrlPuzzleRef.current = false;
    }
  }, [searchParams, setSearchParams]);

  const dismissUrlError = useCallback(() => {
    setDismissedErrorParam(urlParam);
  }, [urlParam]);

  const handleShare = useCallback(() => {
    const param = currentCanonical;
    lastHandledParamRef.current = param;
    urlCanonicalRef.current = param;
    hasSyncedUrlPuzzleRef.current = true;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("puzzle", param);
    setSearchParams(nextParams, { replace: true });
    const url = new URL(window.location.href);
    url.searchParams.set("puzzle", param);
    clipboard.copy(url.toString());
  }, [currentCanonical, searchParams, setSearchParams, clipboard]);

  const acceptPendingSharedPuzzle = useCallback(() => {
    if (!pendingSharedPuzzle || decodedUrl.kind !== "ok") return;
    urlCanonicalRef.current = decodedUrl.canonical;
    hasSyncedUrlPuzzleRef.current = false;
    dispatch(loadPuzzle({ puzzle: pendingSharedPuzzle, tab: "solve" }));
    onPuzzleLoadedRef.current("Loaded shared puzzle from URL.");
  }, [dispatch, pendingSharedPuzzle, decodedUrl]);

  const dismissPendingSharedPuzzle = useCallback(() => {
    clearPuzzleUrlParam();
  }, [clearPuzzleUrlParam]);

  return {
    copied: clipboard.copied,
    urlError,
    dismissUrlError,
    pendingSharedPuzzle,
    handleShare,
    clearPuzzleUrlParam,
    acceptPendingSharedPuzzle,
    dismissPendingSharedPuzzle,
  };
}
