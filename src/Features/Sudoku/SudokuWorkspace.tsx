import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Grid,
  Group,
  Modal,
  Stack,
  Tabs,
  Text,
} from "@mantine/core";
import { IconAlertCircle, IconShare } from "@tabler/icons-react";
import { useDispatch, useSelector } from "react-redux";
import {
  findConflicts,
  getEffectiveBoard,
  hasConflicts,
  isPuzzleSolved,
  type GridSize,
  type KropkiMode,
  type SudokuPuzzle,
  type XvMode,
} from "puzzle-lib/sudoku";
import type { RootState } from "../../Store/rootReducer";
import SudokuBoard from "./SudokuBoard";
import type { SudokuBoardCallbacks, SudokuBoardState } from "./SudokuBoardView";
import {
  QuadrupleClueModal,
  SandwichClueModal,
  type QuadTarget,
  type SandwichTarget,
} from "./SudokuClueModals";
import SudokuCreatePanel, { SudokuCreateInputBar } from "./SudokuCreatePanel";
import SudokuSolvePanel from "./SudokuSolvePanel";
import SudokuToolbar from "./SudokuToolbar";
import { getSudokuSamples } from "./sudokuSamples";
import {
  addArrow,
  addCage,
  addLine,
  addThermo,
  applyCellColor,
  changeGridSize,
  clearAllSandwiches,
  clearBoard,
  clearGivenCells,
  clearKropki,
  clearSolveCells,
  clearXv,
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
  setCreateTool,
  setEntryMode,
  setGlobalRule,
  setHighlightedDigit,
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
import { useSudokuKeyboard } from "./useSudokuKeyboard";
import { useSudokuSolver } from "./useSudokuSolver";
import { useSudokuUrlSync } from "./useSudokuUrlSync";
import type { EntryMode } from "./sudokuConstants";
import styles from "./SudokuWorkspace.module.scss";

const EMPTY_CELLS: number[] = [];

function SudokuWorkspace() {
  const dispatch = useDispatch();
  const state = useSelector((root: RootState) => root.sudoku);
  const {
    puzzle,
    solveState,
    entryMode,
    createTool,
    highlightedDigit,
    settings,
  } = state;
  const mode: "solve" | "create" =
    state.selectedTab === "create" ? "create" : "solve";

  const samples = useMemo(() => getSudokuSamples(), []);

  // Ephemeral UI state kept outside Redux for serializability & drag speed
  const [rawSelectedCells, setSelectedCells] = useState<Set<number>>(new Set());
  const [rawCursorCell, setCursorCell] = useState<number | null>(null);
  const [draftCageState, setDraftCageState] = useState<{
    mode: "solve" | "create";
    size: GridSize;
    cells: number[];
  }>({ mode, size: puzzle.size, cells: [] });
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [sandwichTarget, setSandwichTarget] = useState<SandwichTarget | null>(
    null,
  );
  const [quadTarget, setQuadTarget] = useState<QuadTarget | null>(null);
  const [pendingSample, setPendingSample] = useState<SudokuPuzzle | null>(null);

  const cellCount = puzzle.size * puzzle.size;
  const selectedCells = useMemo(() => {
    let hasOutOfBounds = false;
    for (const idx of rawSelectedCells) {
      if (idx < 0 || idx >= cellCount) {
        hasOutOfBounds = true;
        break;
      }
    }
    if (!hasOutOfBounds) return rawSelectedCells;
    const next = new Set<number>();
    for (const idx of rawSelectedCells) {
      if (idx >= 0 && idx < cellCount) next.add(idx);
    }
    return next;
  }, [rawSelectedCells, cellCount]);

  const cursorCell =
    rawCursorCell !== null && rawCursorCell >= 0 && rawCursorCell < cellCount
      ? rawCursorCell
      : null;

  const draftCageCells =
    draftCageState.mode === mode && draftCageState.size === puzzle.size
      ? draftCageState.cells
      : EMPTY_CELLS;

  const setDraftCageCells = useCallback(
    (cells: number[]) => {
      setDraftCageState({ mode, size: puzzle.size, cells });
    },
    [mode, puzzle.size],
  );

  const board = useMemo(
    () => getEffectiveBoard(puzzle, solveState),
    [puzzle, solveState],
  );
  const conflictBoard = useMemo(
    () => (mode === "create" ? puzzle.givens : board),
    [mode, puzzle.givens, board],
  );
  const conflicts = useMemo(
    () => findConflicts(puzzle, conflictBoard),
    [puzzle, conflictBoard],
  );
  const solved = useMemo(
    () => mode === "solve" && isPuzzleSolved(puzzle, board),
    [mode, puzzle, board],
  );

  const handleSelectHintTarget = useCallback((cellIdx: number) => {
    setSelectedCells(new Set([cellIdx]));
    setCursorCell(cellIdx);
  }, []);

  const solver = useSudokuSolver({
    puzzle,
    solveState,
    board,
    mode,
    onSelectHintTarget: handleSelectHintTarget,
    onStatusNotice: setStatusNotice,
  });

  const hasSolveEntries = useMemo(
    () => hasSolveProgress(solveState),
    [solveState],
  );
  const hasCustomEdits = useMemo(() => hasCustomPuzzleEdits(puzzle), [puzzle]);

  const resetTransientUiState = useCallback(() => {
    setSelectedCells(new Set());
    setCursorCell(null);
    setDraftCageCells([]);
    setSandwichTarget(null);
    setQuadTarget(null);
    setPendingSample(null);
    solver.clearSolverOverlays();
  }, [setDraftCageCells, solver]);

  const handleUrlPuzzleLoaded = useCallback(
    (notice: string) => {
      resetTransientUiState();
      setStatusNotice(notice);
    },
    [resetTransientUiState],
  );

  const urlSync = useSudokuUrlSync({
    puzzle,
    solveState,
    onPuzzleLoaded: handleUrlPuzzleLoaded,
  });

  const commitLoadSample = useCallback(
    (sample: SudokuPuzzle) => {
      dispatch(loadPuzzle({ puzzle: sample, tab: "solve" }));
      resetTransientUiState();
      setStatusNotice(null);
      urlSync.clearPuzzleUrlParam();
    },
    [dispatch, resetTransientUiState, urlSync],
  );

  const handleLoadSample = useCallback(
    (sample: SudokuPuzzle) => {
      if (hasSolveEntries || hasCustomEdits) {
        setPendingSample(sample);
        return;
      }
      commitLoadSample(sample);
    },
    [commitLoadSample, hasCustomEdits, hasSolveEntries],
  );

  const handleInputDigit = useCallback(
    (digit: number, forcedMode?: EntryMode) => {
      if (digit < 1 || digit > puzzle.size) return;
      if (mode === "create") {
        if (selectedCells.size === 0) return;
        dispatch(inputGivenDigit({ cells: [...selectedCells], digit }));
        return;
      }
      if (selectedCells.size === 0) {
        dispatch(setHighlightedDigit(highlightedDigit === digit ? 0 : digit));
        return;
      }
      const targets = [...selectedCells];
      if (targets.every((idx) => puzzle.givens[idx] !== 0)) {
        setStatusNotice(
          "Locked given cells can only be edited in the Create tab.",
        );
        return;
      }
      setStatusNotice(null);
      dispatch(inputSolveDigit({ cells: targets, digit, forcedMode }));
      solver.setHint(null);
    },
    [dispatch, mode, puzzle, selectedCells, highlightedDigit, solver],
  );

  const handleApplyColor = useCallback(
    (colorId: number) => {
      if (mode !== "solve" || selectedCells.size === 0) return;
      dispatch(applyCellColor({ cells: [...selectedCells], colorId }));
    },
    [dispatch, mode, selectedCells],
  );

  const handleClearSelected = useCallback(() => {
    if (selectedCells.size === 0) return;
    if (mode === "create") {
      dispatch(clearGivenCells({ cells: [...selectedCells] }));
      return;
    }
    dispatch(clearSolveCells({ cells: [...selectedCells] }));
    solver.setHint(null);
  }, [dispatch, mode, selectedCells, solver]);

  const handleClearSelection = useCallback(() => {
    setSelectedCells(new Set());
    setCursorCell(null);
  }, []);

  const handleMoveCursor = useCallback((nextIdx: number, extend: boolean) => {
    setCursorCell(nextIdx);
    setSelectedCells((prev) => {
      const next = extend ? new Set(prev) : new Set<number>();
      next.add(nextIdx);
      return next;
    });
  }, []);

  useSudokuKeyboard({
    disabled:
      sandwichTarget !== null || quadTarget !== null || pendingSample !== null,
    mode,
    size: puzzle.size,
    entryMode,
    selectedCells,
    cursorCell,
    hasHint: solver.hint !== null,
    onDismissHint: () => solver.setHint(null),
    onClearSelection: handleClearSelection,
    onMoveCursor: handleMoveCursor,
    onClearSelected: handleClearSelected,
    onApplyColor: handleApplyColor,
    onInputDigit: handleInputDigit,
  });

  const handleEdgeModeChange = useCallback(
    (
      kind: "kropki" | "xv",
      nextMode: KropkiMode | XvMode,
      prevCount: number,
    ) => {
      if (kind === "kropki") {
        dispatch(setKropkiMode(nextMode as KropkiMode));
      } else {
        dispatch(setXvMode(nextMode as XvMode));
      }
      if (nextMode === "none" && prevCount > 0) {
        const noun = kind === "kropki" ? "Kropki dot" : "XV mark";
        setStatusNotice(
          `Cleared ${prevCount} ${noun}${prevCount === 1 ? "" : "s"}.`,
        );
      }
    },
    [dispatch],
  );

  const boardCallbacks = useMemo<SudokuBoardCallbacks>(
    () => ({
      onSelectCells: (cells, additive) => {
        setSelectedCells((prev) => {
          const next = additive ? new Set(prev) : new Set<number>();
          cells.forEach((c) => next.add(c));
          return next;
        });
        if (cells.length > 0) {
          setCursorCell(cells[cells.length - 1]);
        }
      },
      onToggleCellSelection: (idx) => {
        setSelectedCells((prev) => {
          const next = new Set(prev);
          if (next.has(idx)) next.delete(idx);
          else next.add(idx);
          return next;
        });
        setCursorCell(idx);
      },
      onDragSelectCell: (idx, action) => {
        setSelectedCells((prev) => {
          const next = new Set(prev);
          if (action === "remove") next.delete(idx);
          else next.add(idx);
          return next;
        });
        setCursorCell(idx);
      },
      onAddThermo: (path) => dispatch(addThermo(path)),
      onRemoveThermoAt: (bulbIdx) => dispatch(removeThermoAt(bulbIdx)),
      onAddArrow: (circle, shaft) => dispatch(addArrow({ circle, shaft })),
      onRemoveArrowAt: (circleIdx) => dispatch(removeArrowAt(circleIdx)),
      onFinishCageDraft: (cells) => {
        setDraftCageCells(Array.from(new Set(cells)).sort((a, b) => a - b));
      },
      onEdgeToolClick: (edgeKey, tool) =>
        dispatch(toggleEdgeConstraint({ edgeKey, tool })),
      onAddLine: (tool, path) => dispatch(addLine({ tool, path })),
      onRemoveLineAt: (tool, cellIdx) =>
        dispatch(removeLineAt({ tool, cellIdx })),
      onQuadrupleClick: (row, col) => setQuadTarget({ row, col }),
      onSandwichClick: (axis, index) => setSandwichTarget({ axis, index }),
    }),
    [dispatch, setDraftCageCells],
  );

  const boardState = useMemo<SudokuBoardState>(
    () => ({
      puzzle,
      solveState,
      mode,
      createTool,
      selectedCells,
      cursorCell,
      highlightedDigit,
      conflicts,
      hint: solver.hint,
      settings,
      draftCageCells,
    }),
    [
      puzzle,
      solveState,
      mode,
      createTool,
      selectedCells,
      cursorCell,
      highlightedDigit,
      conflicts,
      solver.hint,
      settings,
      draftCageCells,
    ],
  );

  const unsavedWorkLabel =
    hasSolveEntries && hasCustomEdits
      ? "You have unsaved puzzle edits and solve progress on your current board. "
      : hasSolveEntries
        ? "You have unsaved solve progress on your current board. "
        : hasCustomEdits
          ? "You have custom puzzle edits on your current board. "
          : "";

  const showConflictBanner =
    settings.highlightConflicts && hasConflicts(conflicts);

  const initialSandwichValue = sandwichTarget
    ? sandwichTarget.axis === "row"
      ? puzzle.sandwichRows[sandwichTarget.index]
      : puzzle.sandwichCols[sandwichTarget.index]
    : null;

  const initialQuadDigits = quadTarget
    ? (puzzle.quadruples.find(
        (q) => q.row === quadTarget.row && q.col === quadTarget.col,
      )?.digits ?? null)
    : null;

  return (
    <Tabs
      value={mode}
      onChange={(val) => dispatch(selectTab(val))}
      keepMounted={false}
    >
      <Stack gap="sm">
        <div className={styles.tabsBar}>
          <Tabs.List className={styles.tabsList}>
            <Tabs.Tab value="solve">Solve</Tabs.Tab>
            <Tabs.Tab value="create">Create</Tabs.Tab>
          </Tabs.List>

          <SudokuToolbar
            samples={samples}
            copied={urlSync.copied}
            settings={settings}
            onLoadSample={handleLoadSample}
            onShare={urlSync.handleShare}
            onUpdateSettings={(patch) => dispatch(updateSettings(patch))}
          />
        </div>

        {urlSync.urlError && (
          <Alert
            color="red"
            icon={<IconAlertCircle size={16} />}
            withCloseButton
            onClose={urlSync.dismissUrlError}
          >
            {urlSync.urlError}
          </Alert>
        )}

        {urlSync.pendingSharedPuzzle && (
          <Alert
            color="blue"
            title="Load shared puzzle from URL?"
            icon={<IconShare size={16} />}
          >
            <Group justify="space-between" align="center" wrap="wrap" gap="xs">
              <Text size="sm">
                {unsavedWorkLabel}
                Loading{" "}
                <strong>
                  {urlSync.pendingSharedPuzzle.title || "Untitled Puzzle"}
                </strong>{" "}
                will replace your current board.
              </Text>
              <Group gap="xs">
                <Button
                  size="xs"
                  variant="default"
                  onClick={urlSync.dismissPendingSharedPuzzle}
                >
                  Dismiss
                </Button>
                <Button size="xs" onClick={urlSync.acceptPendingSharedPuzzle}>
                  Load Shared Puzzle
                </Button>
              </Group>
            </Group>
          </Alert>
        )}

        {statusNotice && (
          <Alert
            color="blue"
            withCloseButton
            onClose={() => setStatusNotice(null)}
            p="xs"
            role="status"
            aria-live="polite"
          >
            <Text size="xs" fw={600}>
              {statusNotice}
            </Text>
          </Alert>
        )}

        <Grid gap="md" align="flex-start">
          <Grid.Col span={{ base: 12, lg: 7 }}>
            <Stack gap="sm">
              {(puzzle.title || puzzle.author) && (
                <Group gap="xs" justify="center">
                  <Text fw={600} size="sm">
                    {puzzle.title || "Untitled Sudoku"}
                  </Text>
                  {puzzle.author && (
                    <Text size="xs" c="dimmed">
                      by {puzzle.author}
                    </Text>
                  )}
                </Group>
              )}

              {solved && (
                <Alert color="green" p="xs" role="status" aria-live="polite">
                  <Text size="sm" fw={600}>
                    Puzzle Solved! Every cell satisfies all active rules.
                  </Text>
                </Alert>
              )}

              {!solved && showConflictBanner && (
                <Alert color="red" p="xs" role="alert">
                  <Text size="sm" fw={600}>
                    {conflicts.messages[0]}
                    {conflicts.messages.length > 1
                      ? ` (+${conflicts.messages.length - 1} more)`
                      : ""}
                  </Text>
                </Alert>
              )}

              <SudokuBoard state={boardState} callbacks={boardCallbacks} />

              {mode === "create" && (
                <SudokuCreateInputBar
                  size={puzzle.size}
                  createTool={createTool}
                  draftCageCells={draftCageCells}
                  className={styles.boardToolbar}
                  onInputGiven={(d) => handleInputDigit(d)}
                  onClearSelectedGiven={handleClearSelected}
                  onSaveCage={(sum) => {
                    dispatch(addCage({ cells: draftCageCells, sum }));
                    setDraftCageCells([]);
                  }}
                  onCancelCage={() => setDraftCageCells([])}
                />
              )}

              {solver.hint && mode === "solve" && (
                <Alert
                  color={
                    solver.hint.type === "move" || solver.hint.type === "solved"
                      ? "teal"
                      : "yellow"
                  }
                  title={
                    solver.hint.technique
                      ? `${solver.hint.technique} — ${solver.hint.title}`
                      : solver.hint.title
                  }
                  withCloseButton
                  onClose={() => solver.setHint(null)}
                >
                  <Stack gap="xs">
                    <Text size="sm">{solver.hint.explanation}</Text>
                    <Group gap="xs">
                      {solver.hint.type === "move" && (
                        <Button size="xs" onClick={solver.handleApplyHint}>
                          Apply Move
                        </Button>
                      )}
                      <Button
                        size="xs"
                        variant="default"
                        onClick={() => solver.setHint(null)}
                      >
                        Dismiss
                      </Button>
                    </Group>
                  </Stack>
                </Alert>
              )}
            </Stack>
          </Grid.Col>

          <Grid.Col span={{ base: 12, lg: 5 }}>
            <Tabs.Panel value="solve">
              <SudokuSolvePanel
                puzzle={puzzle}
                solveState={solveState}
                entryMode={entryMode}
                highlightedDigit={highlightedDigit}
                selectedCells={selectedCells}
                canUndo={state.solveUndo.length > 0}
                canRedo={state.solveRedo.length > 0}
                isSolving={solver.isSolving}
                onUndo={() => {
                  dispatch(undoSolve());
                  solver.setHint(null);
                }}
                onRedo={() => {
                  dispatch(redoSolve());
                  solver.setHint(null);
                }}
                onNextMove={solver.handleNextMove}
                onSolveProvable={solver.handleSolveProvable}
                onEntryModeChange={(m) => dispatch(setEntryMode(m))}
                onInputDigit={(d) => handleInputDigit(d)}
                onApplyColor={handleApplyColor}
                onClearSelected={handleClearSelected}
                onDeselect={handleClearSelection}
                onResetSolve={() => {
                  dispatch(resetSolveProgress());
                  solver.setHint(null);
                }}
                onToggleHighlightDigit={(d) => dispatch(setHighlightedDigit(d))}
              />
            </Tabs.Panel>

            <Tabs.Panel value="create">
              <SudokuCreatePanel
                puzzle={puzzle}
                hasSolveProgress={hasSolveEntries}
                createTool={createTool}
                canUndo={state.createUndo.length > 0}
                canRedo={state.createRedo.length > 0}
                isVerifying={solver.isVerifying}
                verifyResult={solver.verifyResult}
                onChangeGridSize={(newSize: GridSize) => {
                  dispatch(changeGridSize(newSize));
                  setSelectedCells(new Set());
                  setCursorCell(null);
                  setDraftCageCells([]);
                }}
                onUndo={() => dispatch(undoCreate())}
                onRedo={() => dispatch(redoCreate())}
                onClearBoard={() => {
                  dispatch(clearBoard());
                  setDraftCageCells([]);
                }}
                onTitleChange={(t) => dispatch(setPuzzleTitle(t))}
                onAuthorChange={(a) => dispatch(setPuzzleAuthor(a))}
                onSelectTool={(tool) => {
                  dispatch(setCreateTool(tool));
                  setDraftCageCells([]);
                }}
                onToggleGlobalRule={(rule, value) =>
                  dispatch(setGlobalRule({ rule, value }))
                }
                onKropkiModeChange={(nextMode) =>
                  handleEdgeModeChange(
                    "kropki",
                    nextMode,
                    Object.keys(puzzle.kropki).length,
                  )
                }
                onXvModeChange={(nextMode) =>
                  handleEdgeModeChange(
                    "xv",
                    nextMode,
                    Object.keys(puzzle.xv).length,
                  )
                }
                onRemoveThermo={(i) => dispatch(removeThermoByIndex(i))}
                onRemoveCage={(i) => dispatch(removeCageByIndex(i))}
                onRemoveArrow={(i) => dispatch(removeArrowByIndex(i))}
                onRemoveQuadruple={(i) => dispatch(removeQuadrupleByIndex(i))}
                onRemoveLine={(tool, index) =>
                  dispatch(removeLineByIndex({ tool, index }))
                }
                onClearKropki={() => dispatch(clearKropki())}
                onClearXv={() => dispatch(clearXv())}
                onClearSandwiches={() => dispatch(clearAllSandwiches())}
                onVerify={solver.handleVerify}
                onStartSolving={() => {
                  dispatch(selectTab("solve"));
                  setStatusNotice(
                    "Switched to Solving mode — givens are now locked.",
                  );
                }}
              />
            </Tabs.Panel>
          </Grid.Col>
        </Grid>

        <SandwichClueModal
          target={sandwichTarget}
          size={puzzle.size}
          initialValue={initialSandwichValue}
          onSave={(axis, index, value) =>
            dispatch(setSandwich({ axis, index, value }))
          }
          onClose={() => setSandwichTarget(null)}
        />

        <QuadrupleClueModal
          target={quadTarget}
          size={puzzle.size}
          initialDigits={initialQuadDigits}
          onSave={(row, col, digits) =>
            dispatch(setQuadruple({ row, col, digits }))
          }
          onRemove={(row, col) => dispatch(removeQuadruple({ row, col }))}
          onClose={() => setQuadTarget(null)}
        />

        <Modal
          opened={pendingSample !== null}
          onClose={() => setPendingSample(null)}
          title="Load sample puzzle"
          centered
        >
          <Text size="sm" mb="lg">
            {unsavedWorkLabel}
            Load <strong>{pendingSample?.title || "sample puzzle"}</strong>?
            This will replace your current board and clear undo history.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setPendingSample(null)}>
              Cancel
            </Button>
            <Button
              color="red"
              onClick={() => {
                if (pendingSample) {
                  commitLoadSample(pendingSample);
                }
              }}
            >
              Load Sample
            </Button>
          </Group>
        </Modal>
      </Stack>
    </Tabs>
  );
}

export default SudokuWorkspace;
