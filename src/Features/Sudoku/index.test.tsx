import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { act } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import {
  createEmptyPuzzle,
  encodePuzzleToParam,
  idxOf,
} from "puzzle-lib/sudoku";
import { afterEach, describe, expect, it, vi } from "vitest";
import configureStore from "../../Store/configureStore";
import * as solverClient from "./sudokuSolverClient";
import {
  clearSolveCells,
  inputGivenDigit,
  inputSolveDigit,
  loadPuzzle,
  setGlobalRule,
} from "./sudokuSlice";
import Sudoku from ".";

function RouterBridge({
  onChange,
  onReady,
}: {
  onChange?: (search: string) => void;
  onReady?: (navigate: (to: string) => void) => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  onChange?.(location.search);
  onReady?.((to) => navigate(to));
  return null;
}

function renderSudoku(
  initialEntry = "/solvers/sudoku",
  onSearchChange?: (search: string) => void,
) {
  const { store, persistor } = configureStore();
  // Stop redux-persist from writing test state to localStorage and triggering
  // cross-test rehydration races when localStorage is enabled.
  persistor.pause();
  let navigateFn: (to: string) => void = () => {};
  const result = render(
    <Provider store={store}>
      <HelmetProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <RouterBridge
            onChange={onSearchChange}
            onReady={(fn) => (navigateFn = fn)}
          />
          <Sudoku />
        </MemoryRouter>
      </HelmetProvider>
    </Provider>,
  );
  return {
    store,
    navigate: (to: string) => navigateFn(to),
    ...result,
  };
}

describe("Sudoku feature", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders without crashing and shows Solve/Create tabs with valid panels", () => {
    renderSudoku();
    const solveTab = screen.getByRole("tab", { name: "Solve" });
    const createTab = screen.getByRole("tab", { name: "Create" });
    expect(solveTab).toBeDefined();
    expect(createTab).toBeDefined();
    expect(screen.getByRole("tabpanel")).toBeDefined();
    expect(screen.getByRole("grid")).toBeDefined();
  });

  it("shows prominent Clear button and None/Partial/Full Kropki & XV options in Create tab", () => {
    renderSudoku();
    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    expect(screen.getByRole("button", { name: "Clear" })).toBeDefined();
    expect(screen.getAllByText("None").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Partial").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Full").length).toBeGreaterThanOrEqual(2);
  });

  it("renders creator givens keypad and killer sum input directly below the board", () => {
    renderSudoku();
    fireEvent.click(screen.getByRole("tab", { name: "Create" }));

    const grid = screen.getByRole("grid");
    const toolsHeading = screen.getByText("Drawing & Clue Tools");

    const clearGivenBtn = screen.getByRole("button", { name: "Clear given" });
    expect(
      grid.compareDocumentPosition(clearGivenBtn) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      clearGivenBtn.compareDocumentPosition(toolsHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Killer/ }));
    const sumInput = screen.getByPlaceholderText("Sum (optional)");
    const addCageBtn = screen.getByRole("button", { name: "Add Cage" });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
    expect(
      grid.compareDocumentPosition(sumInput) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      sumInput.compareDocumentPosition(toolsHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      grid.compareDocumentPosition(addCageBtn) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      addCageBtn.compareDocumentPosition(toolsHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("loads a valid shared puzzle and clears stale ?puzzle= URL after Create edits", async () => {
    const shared = createEmptyPuzzle(6);
    shared.title = "Shared Mini";
    shared.givens[0] = 4;
    const param = encodePuzzleToParam(shared);

    let latestSearch = "";
    const { store } = renderSudoku(
      `/solvers/sudoku?puzzle=${param}`,
      (s) => (latestSearch = s),
    );
    expect(store.getState().sudoku.puzzle.title).toBe("Shared Mini");
    expect(store.getState().sudoku.puzzle.size).toBe(6);
    expect(store.getState().sudoku.puzzle.givens[0]).toBe(4);
    expect(latestSearch).toContain("puzzle=");

    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Edited Mini" },
    });

    await waitFor(() => {
      expect(latestSearch).toBe("");
    });
  });

  it("shows error alerts for invalid or oversized ?puzzle= query parameters", () => {
    const { unmount } = renderSudoku("/solvers/sudoku?puzzle=invalid");
    expect(
      screen.getByText("The shared puzzle link is invalid or corrupted."),
    ).toBeDefined();
    unmount();

    const oversized = "1r" + "A".repeat(8200);
    renderSudoku(`/solvers/sudoku?puzzle=${oversized}`);
    expect(
      screen.getByText(
        "The shared puzzle link exceeds the maximum supported size.",
      ),
    ).toBeDefined();
  });

  it("handles keyboard navigation, digit/note entry, mode switching, and undo", () => {
    const { store } = renderSudoku();
    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(6), tab: "solve" }),
      );
    });

    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "5", code: "Digit5" });
    expect(store.getState().sudoku.solveState.values[0]).toBe(5);

    fireEvent.keyDown(window, { key: "ArrowRight", shiftKey: true });
    fireEvent.keyDown(window, { key: "ArrowLeft", shiftKey: true });
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(store.getState().sudoku.solveState.values[idxOf(1, 0, 6)]).toBe(0);

    fireEvent.keyDown(window, { key: "3", code: "Digit3", shiftKey: true });
    expect(
      store.getState().sudoku.solveState.edgeMarks[idxOf(1, 0, 6)] & (1 << 2),
    ).toBeGreaterThan(0);

    fireEvent.keyDown(window, { key: "2", code: "Digit2", ctrlKey: true });
    expect(
      store.getState().sudoku.solveState.centerMarks[idxOf(1, 0, 6)] & (1 << 1),
    ).toBeGreaterThan(0);

    fireEvent.keyDown(window, { key: "x" });
    expect(store.getState().sudoku.entryMode).toBe("edge");
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    expect(store.getState().sudoku.solveState.centerMarks[idxOf(1, 0, 6)]).toBe(
      0,
    );
  });

  it("ignores browser-modified shortcuts and suppresses shortcuts behind confirmation modals", async () => {
    const { store } = renderSudoku();
    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(6), tab: "solve" }),
      );
    });

    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "4", code: "Digit4", metaKey: true });
    expect(store.getState().sudoku.solveState.values[0]).toBe(0);

    fireEvent.keyDown(window, { key: "2", code: "Digit2", ctrlKey: true });
    fireEvent.keyDown(window, { key: "0", ctrlKey: true });
    expect(store.getState().sudoku.solveState.centerMarks[0]).not.toBe(0);

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => {
      expect(
        screen.getByText(/You can undo this with Ctrl\+Z\./),
      ).toBeDefined();
    });
    fireEvent.keyDown(window, { key: "6", code: "Digit6" });
    expect(store.getState().sudoku.solveState.values[0]).toBe(0);
  });

  it("does not report phantom conflicts in Create mode from hidden Solve entries", () => {
    const { store } = renderSudoku();
    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(6), tab: "solve" }),
      );
      store.dispatch(
        inputSolveDigit({ cells: [0], digit: 5, forcedMode: "value" }),
      );
    });

    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "5", code: "Digit5" });

    expect(store.getState().sudoku.puzzle.givens[1]).toBe(5);
    expect(screen.queryByText(/Duplicate 5/)).toBeNull();
  });

  it("handles Hint -> Apply Move and Solve timeout/error states cleanly", async () => {
    const hintSpy = vi
      .spyOn(solverClient, "runGetNextMoveAsync")
      .mockResolvedValue({
        type: "move",
        technique: "Naked Single",
        title: "Place 4 in R1C1",
        explanation: "Only candidate remaining.",
        targetCell: 0,
        digit: 4,
        highlightCells: [1],
      });

    const solveSpy = vi
      .spyOn(solverClient, "runSolveProvableAsync")
      .mockResolvedValueOnce({
        status: "ok",
        solvedCells: [{ idx: 1, digit: 2 }],
        ambiguousCells: [],
        ambiguousCount: 0,
        uncheckedCells: [2, 3],
        uncheckedCount: 2,
        totalEmpty: 3,
        timedOut: true,
        unique: false,
      })
      .mockRejectedValueOnce(new Error("worker crashed"));

    const { store } = renderSudoku();
    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(6), tab: "solve" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Hint" }));
    await waitFor(() => {
      expect(screen.getByText(/Naked Single — Place 4 in R1C1/)).toBeDefined();
    });
    expect(hintSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Apply Move" }));
    expect(store.getState().sudoku.solveState.values[0]).toBe(4);

    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    await waitFor(() => {
      expect(
        screen.getByText(
          /Search limit reached before checking 2 remaining empty cells\./,
        ),
      ).toBeDefined();
    });
    expect(store.getState().sudoku.solveState.values[1]).toBe(2);

    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    await waitFor(() => {
      expect(
        screen.getByText("Could not solve puzzle due to a solver error."),
      ).toBeDefined();
    });
    expect(solveSpy).toHaveBeenCalledTimes(2);
  });

  it("displays accurate Create verification messages for timed-out and already-solved puzzles", async () => {
    vi.spyOn(solverClient, "runSolveProvableAsync")
      .mockResolvedValueOnce({
        status: "ok",
        solvedCells: [],
        ambiguousCount: 0,
        uncheckedCount: 30,
        totalEmpty: 30,
        timedOut: true,
        unique: false,
      })
      .mockResolvedValueOnce({
        status: "already_solved",
        message: "The puzzle is already completely solved!",
        solvedCells: [],
        ambiguousCount: 0,
        unique: true,
      });

    renderSudoku();
    fireEvent.click(screen.getByRole("tab", { name: "Create" }));

    fireEvent.click(screen.getByRole("button", { name: "Check Solvability" }));
    await waitFor(() => {
      expect(
        screen.getByText(/Search timed out before verifying uniqueness/),
      ).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: "Check Solvability" }));
    await waitFor(() => {
      expect(
        screen.getByText("The puzzle is already completely solved!"),
      ).toBeDefined();
    });
  });

  it("prompts before overwriting solve progress on shared URL and confirms grid resize", async () => {
    const shared = createEmptyPuzzle(6);
    shared.title = "Incoming Shared";
    const param = encodePuzzleToParam(shared);

    const { store, navigate } = renderSudoku("/solvers/sudoku");
    act(() => {
      store.dispatch(
        inputSolveDigit({ cells: [2], digit: 4, forcedMode: "value" }),
      );
    });
    expect(store.getState().sudoku.solveState.values[2]).toBe(4);

    act(() => {
      navigate(`/solvers/sudoku?puzzle=${param}`);
    });
    await waitFor(() => {
      expect(screen.getByText("Load shared puzzle from URL?")).toBeDefined();
    });
    fireEvent.click(screen.getByRole("button", { name: "Load Shared Puzzle" }));
    expect(store.getState().sudoku.puzzle.title).toBe("Incoming Shared");
    expect(store.getState().sudoku.puzzle.size).toBe(6);

    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "3", code: "Digit3" });
    fireEvent.click(screen.getByText("9×9 (3×3)"));
    await waitFor(() => {
      expect(screen.getByText("Switch grid size")).toBeDefined();
    });
    fireEvent.click(screen.getByRole("button", { name: "Switch size" }));
    expect(store.getState().sudoku.puzzle.size).toBe(9);
  });

  it("discards stale async solver responses when puzzle changes mid-flight", async () => {
    let resolveSolve!: (val: {
      status: "ok";
      solvedCells: Array<{ idx: number; digit: number }>;
      ambiguousCount: number;
      unique: boolean;
    }) => void;
    vi.spyOn(solverClient, "runSolveProvableAsync").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSolve = resolve;
        }),
    );

    const { store } = renderSudoku();
    fireEvent.click(screen.getByRole("button", { name: "Solve" }));

    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(6), tab: "solve" }),
      );
    });
    await act(async () => {
      resolveSolve({
        status: "ok",
        solvedCells: [{ idx: 80, digit: 9 }],
        ambiguousCount: 0,
        unique: true,
      });
    });

    await waitFor(() => {
      expect(store.getState().sudoku.solveState.values).toHaveLength(36);
    });
    expect(
      store.getState().sudoku.solveState.values.every((v) => v === 0),
    ).toBe(true);
  });

  it("confirms grid resize when only solve progress exists on an empty board", async () => {
    const { store } = renderSudoku();
    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(9), tab: "solve" }),
      );
      store.dispatch(
        inputSolveDigit({ cells: [0], digit: 5, forcedMode: "value" }),
      );
    });

    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    fireEvent.click(screen.getByText("6×6 (2×3)"));
    await waitFor(() => {
      expect(screen.getByText("Switch grid size")).toBeDefined();
    });
    expect(store.getState().sudoku.puzzle.size).toBe(9);

    fireEvent.click(screen.getByRole("button", { name: "Switch size" }));
    expect(store.getState().sudoku.puzzle.size).toBe(6);
  });

  it("allows color shortcuts 7-9 on 6x6 boards while keeping value input bounded to 1-6", () => {
    const { store } = renderSudoku();
    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(6), tab: "solve" }),
      );
    });

    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "7", code: "Digit7" });
    expect(store.getState().sudoku.solveState.values[0]).toBe(0);

    fireEvent.keyDown(window, { key: "v" });
    expect(store.getState().sudoku.entryMode).toBe("color");

    fireEvent.keyDown(window, { key: "7", code: "Digit7" });
    expect(store.getState().sudoku.solveState.colors[0]).toBe(7);
    fireEvent.keyDown(window, { key: "9", code: "Digit9" });
    expect(store.getState().sudoku.solveState.colors[0]).toBe(9);
  });

  it("clears cached hints when the puzzle changes in Create mode", async () => {
    vi.spyOn(solverClient, "runGetNextMoveAsync").mockResolvedValue({
      type: "move",
      technique: "Naked Single",
      title: "Place 4 in R1C1",
      explanation: "Only candidate remaining.",
      targetCell: 0,
      digit: 4,
      highlightCells: [],
    });

    const { store } = renderSudoku();
    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(6), tab: "solve" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Hint" }));
    await waitFor(() => {
      expect(screen.getByText(/Naked Single — Place 4 in R1C1/)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "2", code: "Digit2" });
    fireEvent.click(screen.getByRole("tab", { name: "Solve" }));

    expect(screen.queryByText(/Naked Single — Place 4 in R1C1/)).toBeNull();
  });

  it("keeps the pending shared URL prompt visible after clearing the last solve entry", async () => {
    const shared = createEmptyPuzzle(6);
    shared.title = "Pending Shared";
    const param = encodePuzzleToParam(shared);

    const { store, navigate } = renderSudoku("/solvers/sudoku");
    act(() => {
      store.dispatch(
        inputSolveDigit({ cells: [2], digit: 3, forcedMode: "value" }),
      );
    });
    expect(store.getState().sudoku.solveState.values[2]).toBe(3);

    act(() => {
      navigate(`/solvers/sudoku?puzzle=${param}`);
    });
    await waitFor(() => {
      expect(screen.getByText("Load shared puzzle from URL?")).toBeDefined();
    });

    act(() => {
      store.dispatch(clearSolveCells({ cells: [2] }));
    });
    expect(store.getState().sudoku.solveState.values[2]).toBe(0);
    expect(screen.getByText("Load shared puzzle from URL?")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Load Shared Puzzle" }));
    expect(store.getState().sudoku.puzzle.title).toBe("Pending Shared");
  });

  it("preserves tab keyboard navigation when focus is on a tab element", () => {
    renderSudoku();
    const solveTab = screen.getByRole("tab", { name: "Solve" });
    const createTab = screen.getByRole("tab", { name: "Create" });
    solveTab.focus();

    fireEvent.keyDown(solveTab, { key: "ArrowRight" });
    expect(document.activeElement).toBe(createTab);
    expect(
      screen.getByRole("grid").getAttribute("aria-activedescendant"),
    ).toBeNull();
  });

  it("protects custom Create work when loading a shared URL and preserves pending URL across Create edits", async () => {
    const sharedA = createEmptyPuzzle(6);
    sharedA.title = "Shared A";
    sharedA.givens[0] = 2;
    const paramA = encodePuzzleToParam(sharedA);

    const sharedB = createEmptyPuzzle(6);
    sharedB.title = "Shared B";
    sharedB.givens[1] = 3;
    const paramB = encodePuzzleToParam(sharedB);

    let latestSearch = "";
    const { store, navigate } = renderSudoku(
      `/solvers/sudoku?puzzle=${paramA}`,
      (s) => (latestSearch = s),
    );
    expect(store.getState().sudoku.puzzle.title).toBe("Shared A");

    // Navigate to ?puzzle=B while custom puzzle A is on the board: must prompt.
    act(() => {
      navigate(`/solvers/sudoku?puzzle=${paramB}`);
    });
    await waitFor(() => {
      expect(screen.getByText("Load shared puzzle from URL?")).toBeDefined();
    });
    expect(store.getState().sudoku.puzzle.title).toBe("Shared A");

    // Editing A in Create must NOT wipe the pending ?puzzle=B URL or prompt.
    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Edited A" },
    });
    expect(latestSearch).toContain(paramB);
    expect(screen.getByText("Load shared puzzle from URL?")).toBeDefined();

    // Accepting the pending shared URL replaces the board and resets overlays.
    fireEvent.click(screen.getByRole("button", { name: "Load Shared Puzzle" }));
    expect(store.getState().sudoku.puzzle.title).toBe("Shared B");
  });

  it("clears verification overlays on URL load and preserves invalid URL errors across Create edits", async () => {
    vi.spyOn(solverClient, "runSolveProvableAsync").mockResolvedValue({
      status: "already_solved",
      message: "The puzzle is already completely solved!",
      solvedCells: [],
      ambiguousCount: 0,
      unique: true,
    });

    const sharedA = createEmptyPuzzle(6);
    sharedA.title = "Shared A";
    sharedA.givens[0] = 1;
    const paramA = encodePuzzleToParam(sharedA);

    const sharedB = createEmptyPuzzle(6);
    sharedB.title = "Shared B";
    sharedB.givens[2] = 4;
    const paramB = encodePuzzleToParam(sharedB);

    let latestSearch = "";
    const { store, navigate } = renderSudoku(
      `/solvers/sudoku?puzzle=${paramA}`,
      (s) => (latestSearch = s),
    );
    expect(store.getState().sudoku.puzzle.title).toBe("Shared A");

    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    fireEvent.click(screen.getByRole("button", { name: "Check Solvability" }));
    await waitFor(() => {
      expect(
        screen.getByText("The puzzle is already completely solved!"),
      ).toBeDefined();
    });

    // Navigating to an invalid ?puzzle= resets sync refs so editing A won't clear it.
    act(() => {
      navigate("/solvers/sudoku?puzzle=invalid");
    });
    await waitFor(() => {
      expect(
        screen.getByText("The shared puzzle link is invalid or corrupted."),
      ).toBeDefined();
    });
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Still Editing A" },
    });
    expect(latestSearch).toBe("?puzzle=invalid");

    // Loading a new shared puzzle clears previous verification overlay.
    act(() => {
      navigate(`/solvers/sudoku?puzzle=${paramB}`);
    });
    await waitFor(() => {
      expect(screen.getByText("Load shared puzzle from URL?")).toBeDefined();
    });
    fireEvent.click(screen.getByRole("button", { name: "Load Shared Puzzle" }));
    expect(store.getState().sudoku.puzzle.title).toBe("Shared B");
    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    expect(
      screen.queryByText("The puzzle is already completely solved!"),
    ).toBeNull();
  });

  it("discards in-flight Solve requests when switching to the Create tab", async () => {
    let resolveSolve!: (val: {
      status: "ok";
      solvedCells: Array<{ idx: number; digit: number }>;
      ambiguousCount: number;
      unique: boolean;
    }) => void;
    let capturedSignal: AbortSignal | undefined;
    vi.spyOn(solverClient, "runSolveProvableAsync").mockImplementation(
      (_puzzle, _board, _options, signal) => {
        capturedSignal = signal;
        return new Promise((resolve) => {
          resolveSolve = resolve;
        });
      },
    );

    const { store } = renderSudoku();
    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(6), tab: "solve" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Solve" }));
    expect(capturedSignal?.aborted).toBe(false);

    // Switch to Create tab before solver responds.
    fireEvent.click(screen.getByRole("tab", { name: "Create" }));
    expect(capturedSignal?.aborted).toBe(true);

    await act(async () => {
      resolveSolve({
        status: "ok",
        solvedCells: [{ idx: 0, digit: 4 }],
        ambiguousCount: 0,
        unique: true,
      });
    });

    expect(store.getState().sudoku.solveState.values[0]).toBe(0);
    expect(screen.queryByText(/Solved all/)).toBeNull();
  });

  it("confirms sample loading when solve progress or custom Create edits exist", async () => {
    const { store } = renderSudoku();

    // Fresh untouched default sample loads another sample without prompting.
    fireEvent.click(screen.getByRole("button", { name: "Samples" }));
    fireEvent.click(await screen.findByText("6×6 Thermo & Kropki"));
    expect(store.getState().sudoku.puzzle.title).toBe("6×6 Thermo & Kropki");
    expect(screen.queryByText("Load sample puzzle")).toBeNull();

    // After adding solve progress, selecting a sample prompts for confirmation.
    act(() => {
      store.dispatch(
        inputSolveDigit({ cells: [0], digit: 1, forcedMode: "value" }),
      );
    });
    fireEvent.click(screen.getByRole("button", { name: "Samples" }));
    fireEvent.click(await screen.findByText("Miracle Sudoku"));
    await waitFor(() => {
      expect(screen.getByText("Load sample puzzle")).toBeDefined();
    });
    expect(store.getState().sudoku.puzzle.title).toBe("6×6 Thermo & Kropki");

    fireEvent.click(screen.getByRole("button", { name: "Load Sample" }));
    expect(store.getState().sudoku.puzzle.title).toBe("Miracle Sudoku");

    // Custom Create edit also triggers confirmation.
    act(() => {
      store.dispatch(inputGivenDigit({ cells: [1], digit: 7 }));
    });
    fireEvent.click(screen.getByRole("button", { name: "Samples" }));
    fireEvent.click(await screen.findByText("Classic Starter"));
    await waitFor(() => {
      expect(screen.getByText("Load sample puzzle")).toBeDefined();
    });
  });

  it("confirms grid resize when only a global rule is enabled on an empty board", async () => {
    const { store } = renderSudoku();
    act(() => {
      store.dispatch(
        loadPuzzle({ puzzle: createEmptyPuzzle(9), tab: "create" }),
      );
      store.dispatch(setGlobalRule({ rule: "antiKnight", value: true }));
    });

    fireEvent.click(screen.getByText("6×6 (2×3)"));
    await waitFor(() => {
      expect(screen.getByText("Switch grid size")).toBeDefined();
    });
    expect(store.getState().sudoku.puzzle.size).toBe(9);
  });
});
