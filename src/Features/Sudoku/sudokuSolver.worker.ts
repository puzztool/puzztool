import {
  getNextMove,
  solveProvable,
  type HintResult,
  type SolveProvableOptions,
  type SolveProvableResult,
  type SudokuPuzzle,
} from "puzzle-lib/sudoku";

export type SolverWorkerRequest =
  | {
      id: number;
      kind: "solveProvable";
      puzzle: SudokuPuzzle;
      board: number[];
      options?: SolveProvableOptions;
    }
  | {
      id: number;
      kind: "getNextMove";
      puzzle: SudokuPuzzle;
      board: number[];
    };

export type SolverWorkerResponse =
  | { id: number; ok: true; result: SolveProvableResult | HintResult }
  | { id: number; ok: false; error: string };

interface SolverWorkerScope {
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<SolverWorkerRequest>) => void,
  ): void;
  postMessage(message: SolverWorkerResponse, transfer?: Transferable[]): void;
  close(): void;
}

export function handleSolverRequest(
  msg: SolverWorkerRequest,
): SolverWorkerResponse {
  try {
    let result: SolveProvableResult | HintResult;
    switch (msg.kind) {
      case "solveProvable":
        result = solveProvable(msg.puzzle, msg.board, msg.options);
        break;
      case "getNextMove":
        result = getNextMove(msg.puzzle, msg.board);
        break;
      default: {
        const exhaustive: never = msg;
        throw new Error(
          `Unknown solver request kind: ${String((exhaustive as { kind?: unknown }).kind)}`,
        );
      }
    }
    return { id: msg.id, ok: true, result };
  } catch (err) {
    return {
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

if (typeof self !== "undefined" && "DedicatedWorkerGlobalScope" in self) {
  const workerScope = self as unknown as SolverWorkerScope;
  workerScope.addEventListener("message", (event) => {
    workerScope.postMessage(handleSolverRequest(event.data));
  });
}
