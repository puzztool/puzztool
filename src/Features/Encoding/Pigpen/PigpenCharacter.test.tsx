import { render, screen } from "@/test-utils";
import { PigpenEncoding, PigpenSegment } from "puzzle-lib/pigpen";
import { describe, expect, test, vi } from "vitest";
import PigpenCharacter from "./PigpenCharacter";

function encodingOf(...segments: PigpenSegment[]): PigpenEncoding {
  return segments.reduce<number>(
    (acc, segment) => acc | segment,
    0,
  ) as PigpenEncoding;
}

describe("PigpenCharacter", () => {
  test.each([
    [PigpenSegment.NorthEast, PigpenSegment.SouthWest],
    [PigpenSegment.NorthWest, PigpenSegment.SouthEast],
    [PigpenSegment.SouthEast, PigpenSegment.NorthWest],
    [PigpenSegment.SouthWest, PigpenSegment.NorthEast],
  ])("blocks the opposite diagonal when %s is active", (active, opposite) => {
    render(<PigpenCharacter encoding={encodingOf(active)} onClick={vi.fn()} />);

    expect(
      screen.queryByRole("button", {
        name: `${labelOf(active)} segment`,
      }),
    ).not.toBeNull();
    expect(
      screen.queryByRole("button", {
        name: `${labelOf(opposite)} segment`,
      }),
    ).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(4);
  });

  test("allows both diagonals adjacent to the active diagonal", () => {
    render(
      <PigpenCharacter
        encoding={encodingOf(PigpenSegment.NorthEast)}
        onClick={vi.fn()}
      />,
    );

    for (const segment of [PigpenSegment.NorthWest, PigpenSegment.SouthEast]) {
      expect(
        screen.queryByRole("button", { name: `${labelOf(segment)} segment` }),
      ).not.toBeNull();
    }
  });
});

function labelOf(segment: PigpenSegment): string {
  switch (segment) {
    case PigpenSegment.NorthWest:
      return "North-West";
    case PigpenSegment.NorthEast:
      return "North-East";
    case PigpenSegment.SouthEast:
      return "South-East";
    case PigpenSegment.SouthWest:
      return "South-West";
    default:
      return "";
  }
}
