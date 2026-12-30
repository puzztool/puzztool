import { fireEvent, render, screen } from "@/test-utils";
import {
  PigpenEncoding,
  PigpenSegment,
  togglePigpenSegment,
} from "puzzle-lib/pigpen";
import { describe, expect, test, vi } from "vitest";
import PigpenCharacter from "./PigpenCharacter";

const GRID_LABELS = [
  "North segment",
  "East segment",
  "South segment",
  "West segment",
];

const DIAGONAL_LABELS = [
  "North-West segment",
  "North-East segment",
  "South-East segment",
  "South-West segment",
];

function renderCharacter(
  encoding: PigpenEncoding,
  onClick: (encoding: PigpenEncoding) => void = vi.fn(),
) {
  render(<PigpenCharacter encoding={encoding} onClick={onClick} />);
}

test("renders all segments and dot enabled when encoding is None", () => {
  renderCharacter(PigpenEncoding.None);

  for (const name of [...GRID_LABELS, ...DIAGONAL_LABELS, "Dot"]) {
    const button = screen.queryByRole("button", { name });
    expect(button).not.toBeNull();
    expect(button?.getAttribute("aria-pressed")).toBe("false");
  }
});

describe("diagonal segment adjacency", () => {
  const cases = [
    {
      selected: PigpenSegment.NorthEast,
      selectedLabel: "North-East segment",
      adjacent: ["North-West segment", "South-East segment"],
      opposite: "South-West segment",
    },
    {
      selected: PigpenSegment.NorthWest,
      selectedLabel: "North-West segment",
      adjacent: ["North-East segment", "South-West segment"],
      opposite: "South-East segment",
    },
    {
      selected: PigpenSegment.SouthEast,
      selectedLabel: "South-East segment",
      adjacent: ["North-East segment", "South-West segment"],
      opposite: "North-West segment",
    },
    {
      selected: PigpenSegment.SouthWest,
      selectedLabel: "South-West segment",
      adjacent: ["North-West segment", "South-East segment"],
      opposite: "North-East segment",
    },
  ];

  test.each(cases)(
    "selecting $selectedLabel disables $opposite",
    ({ selected, selectedLabel, adjacent, opposite }) => {
      const encoding = togglePigpenSegment(PigpenEncoding.None, selected);
      renderCharacter(encoding);

      // Opposite diagonal is disabled
      expect(screen.queryByRole("button", { name: opposite })).toBeNull();

      // Selected diagonal stays enabled so it can be toggled off
      const active = screen.queryByRole("button", { name: selectedLabel });
      expect(active).not.toBeNull();
      expect(active?.getAttribute("aria-pressed")).toBe("true");

      // Adjacent diagonals remain selectable
      for (const name of adjacent) {
        const button = screen.queryByRole("button", { name });
        expect(button).not.toBeNull();
        expect(button?.getAttribute("aria-pressed")).toBe("false");
      }

      // Grid segments are locked out while dot stays available
      for (const name of GRID_LABELS) {
        expect(screen.queryByRole("button", { name })).toBeNull();
      }
      expect(screen.queryByRole("button", { name: "Dot" })).not.toBeNull();
    },
  );

  test("selecting an adjacent pair disables both remaining diagonals", () => {
    renderCharacter(PigpenEncoding.LetterS);

    const nw = screen.queryByRole("button", { name: "North-West segment" });
    const ne = screen.queryByRole("button", { name: "North-East segment" });
    const se = screen.queryByRole("button", { name: "South-East segment" });
    const sw = screen.queryByRole("button", { name: "South-West segment" });

    expect(nw?.getAttribute("aria-pressed")).toBe("true");
    expect(ne?.getAttribute("aria-pressed")).toBe("true");
    expect(se).toBeNull();
    expect(sw).toBeNull();
    expect(screen.queryByRole("button", { name: "Dot" })).not.toBeNull();
  });

  test("preserves diagonal adjacency when dot is active", () => {
    const withNE = togglePigpenSegment(
      PigpenEncoding.None,
      PigpenSegment.NorthEast,
    );
    const withNEAndDot = togglePigpenSegment(withNE, PigpenSegment.Dot);
    renderCharacter(withNEAndDot);

    const sw = screen.queryByRole("button", { name: "South-West segment" });
    const nw = screen.queryByRole("button", { name: "North-West segment" });
    const se = screen.queryByRole("button", { name: "South-East segment" });
    const dot = screen.queryByRole("button", { name: "Dot" });

    expect(sw).toBeNull();
    expect(nw).not.toBeNull();
    expect(se).not.toBeNull();
    expect(dot?.getAttribute("aria-pressed")).toBe("true");
  });

  test("toggles active diagonal off and selects adjacent diagonal", () => {
    const onClick = vi.fn();
    const withNE = togglePigpenSegment(
      PigpenEncoding.None,
      PigpenSegment.NorthEast,
    );
    renderCharacter(withNE, onClick);

    const ne = screen.getByRole("button", { name: "North-East segment" });
    fireEvent.click(ne);
    expect(onClick).toHaveBeenCalledWith(PigpenEncoding.None);

    const nw = screen.getByRole("button", { name: "North-West segment" });
    fireEvent.click(nw);
    expect(onClick).toHaveBeenCalledWith(PigpenEncoding.LetterS);
  });

  test("keeps active segments clickable for opposite pairs", () => {
    const onClick = vi.fn();
    const withNE = togglePigpenSegment(
      PigpenEncoding.None,
      PigpenSegment.NorthEast,
    );
    const withOppositePair = togglePigpenSegment(
      withNE,
      PigpenSegment.SouthWest,
    );
    renderCharacter(withOppositePair, onClick);

    const ne = screen.getByRole("button", { name: "North-East segment" });
    const sw = screen.getByRole("button", { name: "South-West segment" });
    expect(ne.getAttribute("aria-pressed")).toBe("true");
    expect(sw.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(sw);
    expect(onClick).toHaveBeenCalledWith(withNE);
  });
});

test("selecting a grid segment disables all diagonal segments", () => {
  const encoding = togglePigpenSegment(
    PigpenEncoding.None,
    PigpenSegment.North,
  );
  renderCharacter(encoding);

  for (const name of GRID_LABELS) {
    expect(screen.queryByRole("button", { name })).not.toBeNull();
  }
  for (const name of DIAGONAL_LABELS) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
  expect(screen.queryByRole("button", { name: "Dot" })).not.toBeNull();
});
