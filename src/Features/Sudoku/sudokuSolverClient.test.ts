import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyPuzzle } from "puzzle-lib/sudoku";
import {
  isSolverAbortError,
  resetSolverWorker,
  runGetNextMoveAsync,
  runSolveProvableAsync,
  terminateSolverWorker,
} from "./sudokuSolverClient";
import {
  handleSolverRequest,
  type SolverWorkerRequest,
  type SolverWorkerResponse,
} from "./sudokuSolver.worker";

type Listener = (event: unknown) => void;

class MockWorker {
  static instances: MockWorker[] = [];
  listeners = new Map<string, Set<Listener>>();
  posted: SolverWorkerRequest[] = [];
  terminated = false;
  postMessageImpl?: (msg: SolverWorkerRequest) => void;

  constructor() {
    MockWorker.instances.push(this);
  }

  addEventListener(type: string, cb: Listener): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(cb);
  }

  postMessage(msg: SolverWorkerRequest): void {
    this.posted.push(msg);
    this.postMessageImpl?.(msg);
  }

  terminate(): void {
    this.terminated = true;
  }

  emitMessage(data: SolverWorkerResponse): void {
    for (const cb of this.listeners.get("message") ?? []) {
      cb({ data });
    }
  }

  emitError(message: string): { preventDefault: ReturnType<typeof vi.fn> } {
    const preventDefault = vi.fn();
    for (const cb of this.listeners.get("error") ?? []) {
      cb({ message, preventDefault });
    }
    return { preventDefault };
  }

  emitMessageError(): void {
    for (const cb of this.listeners.get("messageerror") ?? []) {
      cb({});
    }
  }
}

describe("sudokuSolverClient", () => {
  const originalWorker = globalThis.Worker;

  beforeEach(() => {
    MockWorker.instances = [];
    resetSolverWorker();
  });

  afterEach(() => {
    resetSolverWorker();
    globalThis.Worker = originalWorker;
  });

  it("falls back synchronously when Worker is unavailable", async () => {
    // @ts-expect-error simulating environment without Web Workers
    globalThis.Worker = undefined;
    const puzzle = createEmptyPuzzle(6);
    const solveRes = await runSolveProvableAsync(puzzle, puzzle.givens.slice());
    const hintRes = await runGetNextMoveAsync(puzzle, puzzle.givens.slice());

    expect(solveRes.status).toBe("ok");
    expect(hintRes.type).toBeDefined();
  });

  it("correlates out-of-order worker responses by request id", async () => {
    globalThis.Worker = MockWorker as unknown as typeof Worker;
    const puzzle = createEmptyPuzzle(6);

    const p1 = runSolveProvableAsync(puzzle, puzzle.givens.slice());
    const p2 = runGetNextMoveAsync(puzzle, puzzle.givens.slice());

    expect(MockWorker.instances).toHaveLength(1);
    const worker = MockWorker.instances[0];
    expect(worker.posted).toHaveLength(2);

    const [req1, req2] = worker.posted;
    worker.emitMessage({
      id: req2.id,
      ok: true,
      result: {
        type: "ambiguous",
        title: "Hint 2",
        explanation: "test",
        targetCell: null,
        digit: null,
        highlightCells: [],
      },
    });
    worker.emitMessage({
      id: req1.id,
      ok: true,
      result: {
        status: "already_solved",
        solvedCells: [],
        ambiguousCount: 0,
        unique: true,
      },
    });

    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1.status).toBe("already_solved");
    expect(res2.title).toBe("Hint 2");
  });

  it("propagates worker-reported application errors without falling back", async () => {
    globalThis.Worker = MockWorker as unknown as typeof Worker;
    const puzzle = createEmptyPuzzle(6);

    const p = runGetNextMoveAsync(puzzle, puzzle.givens.slice());
    const worker = MockWorker.instances[0];
    worker.emitMessage({
      id: worker.posted[0].id,
      ok: false,
      error: "boom",
    });

    await expect(p).rejects.toThrow("boom");
  });

  it("falls back to main thread on async worker error and disables future workers", async () => {
    globalThis.Worker = MockWorker as unknown as typeof Worker;
    const puzzle = createEmptyPuzzle(6);

    const p = runSolveProvableAsync(puzzle, puzzle.givens.slice());
    const worker = MockWorker.instances[0];
    const errEvent = worker.emitError("Failed to load module worker");

    const res = await p;
    expect(res.status).toBe("ok");
    expect(worker.terminated).toBe(true);
    expect(errEvent.preventDefault).toHaveBeenCalledTimes(1);

    // Subsequent calls should bypass worker creation completely.
    const res2 = await runGetNextMoveAsync(puzzle, puzzle.givens.slice());
    expect(res2.type).toBeDefined();
    expect(MockWorker.instances).toHaveLength(1);
  });

  it("cleans up and falls back when postMessage throws synchronously", async () => {
    class ThrowingWorker extends MockWorker {
      constructor() {
        super();
        this.postMessageImpl = () => {
          throw new Error("DataCloneError");
        };
      }
    }
    globalThis.Worker = ThrowingWorker as unknown as typeof Worker;
    const puzzle = createEmptyPuzzle(6);

    const res = await runGetNextMoveAsync(puzzle, puzzle.givens.slice());
    expect(res.type).toBeDefined();
    expect(MockWorker.instances[0].terminated).toBe(true);
    expect(vi.isMockFunction(res)).toBe(false);
  });

  it("falls back to main thread on worker messageerror instead of hanging", async () => {
    globalThis.Worker = MockWorker as unknown as typeof Worker;
    const puzzle = createEmptyPuzzle(6);

    const p = runSolveProvableAsync(puzzle, puzzle.givens.slice());
    const worker = MockWorker.instances[0];
    worker.emitMessageError();

    const res = await p;
    expect(res.status).toBe("ok");
    expect(worker.terminated).toBe(true);
  });

  it("supports AbortSignal cancellation, terminates the worker, and skips sync fallback", async () => {
    globalThis.Worker = MockWorker as unknown as typeof Worker;
    const puzzle = createEmptyPuzzle(6);

    // Pre-aborted signal never spawns a worker or runs sync fallback.
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      runSolveProvableAsync(
        puzzle,
        puzzle.givens.slice(),
        undefined,
        preAborted.signal,
      ),
    ).rejects.toSatisfy(isSolverAbortError);
    expect(MockWorker.instances).toHaveLength(0);

    // Aborting an in-flight request terminates the worker and allows a new worker next time.
    const c1 = new AbortController();
    const p1 = runSolveProvableAsync(
      puzzle,
      puzzle.givens.slice(),
      undefined,
      c1.signal,
    );
    expect(MockWorker.instances).toHaveLength(1);
    c1.abort();
    await expect(p1).rejects.toSatisfy(isSolverAbortError);
    expect(MockWorker.instances[0].terminated).toBe(true);

    // A subsequent request immediately spawns a fresh worker.
    const p2 = runGetNextMoveAsync(puzzle, puzzle.givens.slice());
    expect(MockWorker.instances).toHaveLength(2);
    const worker2 = MockWorker.instances[1];
    worker2.emitMessage({
      id: worker2.posted[0].id,
      ok: true,
      result: {
        type: "ambiguous",
        title: "Fresh Worker",
        explanation: "ok",
        targetCell: null,
        digit: null,
        highlightCells: [],
      },
    });
    expect((await p2).title).toBe("Fresh Worker");

    // Terminating an idle worker cleans it up without disabling future workers.
    terminateSolverWorker();
    expect(worker2.terminated).toBe(true);
  });

  it("re-dispatches other queued requests onto a fresh worker when one request aborts", async () => {
    globalThis.Worker = MockWorker as unknown as typeof Worker;
    const puzzle = createEmptyPuzzle(6);

    const c1 = new AbortController();
    const p1 = runSolveProvableAsync(
      puzzle,
      puzzle.givens.slice(),
      undefined,
      c1.signal,
    );
    const p2 = runGetNextMoveAsync(puzzle, puzzle.givens.slice());
    expect(MockWorker.instances).toHaveLength(1);

    c1.abort();
    await expect(p1).rejects.toSatisfy(isSolverAbortError);
    expect(MockWorker.instances[0].terminated).toBe(true);
    expect(MockWorker.instances).toHaveLength(2);
    const freshWorker = MockWorker.instances[1];
    expect(freshWorker.posted).toHaveLength(1);
    expect(freshWorker.posted[0].kind).toBe("getNextMove");

    freshWorker.emitMessage({
      id: freshWorker.posted[0].id,
      ok: true,
      result: {
        type: "ambiguous",
        title: "Redispatched",
        explanation: "ok",
        targetCell: null,
        digit: null,
        highlightCells: [],
      },
    });
    expect((await p2).title).toBe("Redispatched");
  });
});

describe("sudokuSolver.worker handleSolverRequest", () => {
  it("handles solveProvable, getNextMove, and error serialization directly", () => {
    const puzzle = createEmptyPuzzle(6);

    const solveResp = handleSolverRequest({
      id: 1,
      kind: "solveProvable",
      puzzle,
      board: puzzle.givens.slice(),
    });
    expect(solveResp.ok).toBe(true);
    expect(solveResp.id).toBe(1);

    const hintResp = handleSolverRequest({
      id: 2,
      kind: "getNextMove",
      puzzle,
      board: puzzle.givens.slice(),
    });
    expect(hintResp.ok).toBe(true);
    expect(hintResp.id).toBe(2);

    const unknownResp = handleSolverRequest({
      id: 3,
      kind: "unknownKind" as never,
      puzzle,
      board: puzzle.givens.slice(),
    });
    expect(unknownResp).toEqual({
      id: 3,
      ok: false,
      error: "Unknown solver request kind: unknownKind",
    });
  });
});
