import type {
  HintResult,
  SolveProvableOptions,
  SolveProvableResult,
  SudokuPuzzle,
} from "puzzle-lib/sudoku";
import type {
  SolverWorkerRequest,
  SolverWorkerResponse,
} from "./sudokuSolver.worker";

type WorkerPayload =
  | Omit<Extract<SolverWorkerRequest, { kind: "solveProvable" }>, "id">
  | Omit<Extract<SolverWorkerRequest, { kind: "getNextMove" }>, "id">;

interface PendingRequest<T> {
  payload: WorkerPayload;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
  cleanup?: () => void;
}

class WorkerFallbackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkerFallbackError";
  }
}

function createAbortError(): Error {
  const err = new Error("Sudoku solver request aborted");
  err.name = "AbortError";
  return err;
}

export function isSolverAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError";
}

// Keep a single long-lived worker to avoid re-initializing the bundle on every
// hint/solve call, while falling back to dynamic main-thread execution in
// environments where module Web Workers are unavailable (e.g. jsdom tests or
// restricted CSP setups).
let workerInstance: Worker | null = null;
let workerUnavailable = false;
let nextRequestId = 1;
const pending = new Map<number, PendingRequest<unknown>>();

function teardownWorker(reason: Error): void {
  for (const req of pending.values()) {
    req.cleanup?.();
    req.reject(reason);
  }
  pending.clear();
  workerInstance?.terminate();
  workerInstance = null;
}

function getWorker(): Worker | null {
  if (workerUnavailable || typeof Worker === "undefined") {
    return null;
  }
  if (!workerInstance) {
    try {
      workerInstance = new Worker(
        new URL("./sudokuSolver.worker.ts", import.meta.url),
        { type: "module" },
      );
      workerInstance.addEventListener(
        "message",
        (event: MessageEvent<SolverWorkerResponse>) => {
          const data = event.data;
          const req = pending.get(data.id);
          if (!req) return;
          pending.delete(data.id);
          req.cleanup?.();
          if (data.ok) {
            req.resolve(data.result);
          } else {
            req.reject(new Error(data.error));
          }
        },
      );
      workerInstance.addEventListener("error", (event) => {
        event.preventDefault?.();
        workerUnavailable = true;
        teardownWorker(
          new WorkerFallbackError(
            event.message || "Sudoku solver worker failed",
          ),
        );
      });
      workerInstance.addEventListener("messageerror", () => {
        workerUnavailable = true;
        teardownWorker(
          new WorkerFallbackError(
            "Failed to deserialize Sudoku solver worker message",
          ),
        );
      });
    } catch {
      workerUnavailable = true;
      return null;
    }
  }
  return workerInstance;
}

function sendRequest<T>(
  payload: WorkerPayload,
  signal?: AbortSignal,
): Promise<T> | null {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  const worker = getWorker();
  if (!worker) return null;
  const id = nextRequestId++;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      const req = pending.get(id);
      if (!req) return;
      pending.delete(id);
      req.cleanup?.();
      req.reject(createAbortError());

      // Terminate the worker so an abandoned synchronous search stops burning
      // CPU and does not block subsequent requests.
      if (workerInstance) {
        workerInstance.terminate();
        workerInstance = null;
      }

      // Re-dispatch any other non-aborted queued requests onto a fresh worker.
      if (pending.size > 0) {
        const nextWorker = getWorker();
        if (!nextWorker) {
          teardownWorker(
            new WorkerFallbackError(
              "Sudoku solver worker unavailable after cancellation",
            ),
          );
          return;
        }
        for (const [otherId, otherReq] of pending) {
          try {
            nextWorker.postMessage({ ...otherReq.payload, id: otherId });
          } catch (err) {
            workerUnavailable = true;
            teardownWorker(
              new WorkerFallbackError(
                err instanceof Error ? err.message : "Failed to post to worker",
              ),
            );
            break;
          }
        }
      }
    };

    const cleanup = signal
      ? () => signal.removeEventListener("abort", onAbort)
      : undefined;

    pending.set(id, {
      payload,
      resolve: resolve as (value: unknown) => void,
      reject,
      cleanup,
    });
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      worker.postMessage({ ...payload, id });
    } catch (err) {
      workerUnavailable = true;
      teardownWorker(
        new WorkerFallbackError(
          err instanceof Error ? err.message : "Failed to post to worker",
        ),
      );
    }
  });
}

export function terminateSolverWorker(): void {
  teardownWorker(createAbortError());
}

export function resetSolverWorker(): void {
  teardownWorker(new Error("Sudoku solver worker reset"));
  workerUnavailable = false;
  nextRequestId = 1;
}

export async function runSolveProvableAsync(
  puzzle: SudokuPuzzle,
  board: number[],
  options?: SolveProvableOptions,
  signal?: AbortSignal,
): Promise<SolveProvableResult> {
  if (signal?.aborted) {
    throw createAbortError();
  }
  const promise = sendRequest<SolveProvableResult>(
    {
      kind: "solveProvable",
      puzzle,
      board,
      options,
    },
    signal,
  );
  if (promise) {
    try {
      return await promise;
    } catch (err) {
      if (signal?.aborted) {
        throw createAbortError();
      }
      if (!(err instanceof WorkerFallbackError)) {
        throw err;
      }
    }
  }
  if (signal?.aborted) {
    throw createAbortError();
  }
  const { solveProvable } = await import("puzzle-lib/sudoku");
  if (signal?.aborted) {
    throw createAbortError();
  }
  return solveProvable(puzzle, board, options);
}

export async function runGetNextMoveAsync(
  puzzle: SudokuPuzzle,
  board: number[],
  signal?: AbortSignal,
): Promise<HintResult> {
  if (signal?.aborted) {
    throw createAbortError();
  }
  const promise = sendRequest<HintResult>(
    {
      kind: "getNextMove",
      puzzle,
      board,
    },
    signal,
  );
  if (promise) {
    try {
      return await promise;
    } catch (err) {
      if (signal?.aborted) {
        throw createAbortError();
      }
      if (!(err instanceof WorkerFallbackError)) {
        throw err;
      }
    }
  }
  if (signal?.aborted) {
    throw createAbortError();
  }
  const { getNextMove } = await import("puzzle-lib/sudoku");
  if (signal?.aborted) {
    throw createAbortError();
  }
  return getNextMove(puzzle, board);
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    resetSolverWorker();
  });
}
