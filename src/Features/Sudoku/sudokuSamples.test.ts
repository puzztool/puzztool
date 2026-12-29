import { describe, expect, it } from "vitest";
import { findConflicts, hasConflicts, solveProvable } from "puzzle-lib/sudoku";
import type { PersistedState } from "redux-persist";
import { migrateSudokuState } from "../../Store/rootReducer";
import { getSudokuSamples } from "./sudokuSamples";

describe("sudokuSamples", () => {
  it("provides valid conflict-free puzzles across all built-in samples", () => {
    const samples = getSudokuSamples();
    expect(samples.length).toBeGreaterThanOrEqual(7);

    for (const sample of samples) {
      expect([6, 9]).toContain(sample.size);
      expect(sample.title.trim().length).toBeGreaterThan(0);
      expect(sample.givens).toHaveLength(sample.size * sample.size);
      expect(hasConflicts(findConflicts(sample, sample.givens))).toBe(false);
    }
  });

  it("verifies classic starter is uniquely solvable and ambiguity demo is ambiguous", () => {
    const samples = getSudokuSamples();
    const classic = samples[0];
    const classicRes = solveProvable(classic, classic.givens);
    expect(classicRes.status).toBe("ok");
    expect(classicRes.unique).toBe(true);
    expect(classicRes.ambiguousCount).toBe(0);

    const ambiguous = samples[samples.length - 1];
    const ambRes = solveProvable(ambiguous, ambiguous.givens);
    expect(ambRes.status).toBe("ok");
    expect(ambRes.unique).toBe(false);
    expect(ambRes.ambiguousCount).toBeGreaterThan(0);
  });
});

describe("migrateSudokuState", () => {
  it("handles undefined persisted state safely", async () => {
    const result = await migrateSudokuState(undefined);
    expect(result).toBeUndefined();
  });

  it("backfills missing sameParityLines on persisted v0 puzzles", async () => {
    const v0 = {
      _persist: { version: 0, rehydrated: true },
      puzzle: { size: 9, title: "Old" },
    } as unknown as PersistedState;

    const migrated = (await migrateSudokuState(v0)) as PersistedState & {
      puzzle: { sameParityLines: number[][]; title: string };
    };
    expect(migrated.puzzle.sameParityLines).toEqual([]);
    expect(migrated.puzzle.title).toBe("Old");
  });

  it("preserves existing sameParityLines without overwriting", async () => {
    const existing = {
      _persist: { version: 1, rehydrated: true },
      puzzle: { size: 6, sameParityLines: [[0, 1]] },
    } as unknown as PersistedState;

    const migrated = await migrateSudokuState(existing);
    expect(migrated).toBe(existing);
  });
});
