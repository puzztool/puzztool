import {
  Badge,
  Button,
  Card,
  Group,
  List,
  SimpleGrid,
  Stack,
  Text,
} from "@mantine/core";
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconBackspace,
  IconBulb,
  IconSparkles,
} from "@tabler/icons-react";
import {
  cellName,
  getActiveVariantTags,
  isKropkiActive,
  isXvActive,
  type SolveState,
  type SudokuPuzzle,
} from "puzzle-lib/sudoku";
import ClearButton from "../../Common/ClearButton";
import { SUDOKU_COLOR_PALETTE, type EntryMode } from "./sudokuConstants";

interface SudokuSolvePanelProps {
  puzzle: SudokuPuzzle;
  solveState: SolveState;
  entryMode: EntryMode;
  highlightedDigit: number;
  selectedCells: Set<number>;
  canUndo: boolean;
  canRedo: boolean;
  isSolving: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onNextMove: () => void;
  onSolveProvable: () => void;
  onEntryModeChange: (mode: EntryMode) => void;
  onInputDigit: (digit: number) => void;
  onApplyColor: (colorId: number) => void;
  onClearSelected: () => void;
  onDeselect: () => void;
  onResetSolve: () => void;
  onToggleHighlightDigit: (digit: number) => void;
}

function getActiveRuleDescriptions(puzzle: SudokuPuzzle): string[] {
  const size = puzzle.size;
  const rules = [
    `Standard ${size}×${size} Sudoku (${size === 9 ? "3×3" : "2×3"} boxes)`,
  ];
  if (puzzle.antiKnight) {
    rules.push(
      "Anti-Knight: identical digits cannot be a chess knight's move apart.",
    );
  }
  if (puzzle.antiKing) {
    rules.push(
      "Anti-King: identical digits cannot be a chess king's move apart (including diagonally).",
    );
  }
  if (puzzle.nonConsecutive) {
    rules.push(
      "Nonconsecutive: orthogonally adjacent cells cannot contain consecutive digits.",
    );
  }
  if (puzzle.thermos.length > 0) {
    rules.push("Thermometers: digits strictly increase from bulb to tip.");
  }
  if (puzzle.palindromes.length > 0) {
    rules.push(
      "Palindrome lines (gray): digits read the same forwards and backwards.",
    );
  }
  if (puzzle.parityLines.length > 0) {
    rules.push(
      "Alternating Parity lines (yellow): digits alternate between odd and even.",
    );
  }
  if (puzzle.sameParityLines.length > 0) {
    rules.push(
      "Parity lines (light brown): all digits along a line have the same odd/even parity (different lines may differ).",
    );
  }
  if (puzzle.germanWhispers.length > 0) {
    rules.push(
      "German Whispers (green): adjacent digits differ by at least 5.",
    );
  }
  if (puzzle.renbans.length > 0) {
    rules.push(
      "Renban lines (magenta): non-repeating set of consecutive digits in any order.",
    );
  }
  if (puzzle.modularLines.length > 0) {
    rules.push(
      "Modular lines (blue): every three consecutive cells have distinct mod-3 residues.",
    );
  }
  if (puzzle.regionSumLines.length > 0) {
    rules.push(
      "Region Sum lines (cyan): box borders split each line into equal-sum segments.",
    );
  }
  if (puzzle.tenLines.length > 0) {
    rules.push(
      "10-Lines (slate): each line divides into contiguous segments summing to 10.",
    );
  }
  if (puzzle.quadruples.length > 0) {
    rules.push(
      "Quadruples: digits inside a corner circle appear in its four surrounding cells.",
    );
  }
  if (puzzle.cages.length > 0) {
    rules.push(
      "Killer Cages: digits inside dotted cages do not repeat and sum to the label.",
    );
  }
  if (puzzle.arrows.length > 0) {
    rules.push(
      "Arrows: digits along each arrow shaft sum to the digit in its circle.",
    );
  }
  if (
    puzzle.sandwichRows.some((v) => v !== null) ||
    puzzle.sandwichCols.some((v) => v !== null)
  ) {
    rules.push(
      `Sandwich: outside clues give the sum of digits strictly between 1 and ${size}.`,
    );
  }
  if (
    isKropkiActive(puzzle) &&
    (Object.keys(puzzle.kropki).length > 0 || puzzle.kropkiMode === "full")
  ) {
    rules.push(
      puzzle.kropkiMode === "full"
        ? "Full Kropki: White = consecutive, Black = 1:2 ratio. ALL possible dots shown."
        : "Partial Kropki: White = consecutive, Black = 1:2 ratio (not all dots shown).",
    );
  }
  if (
    isXvActive(puzzle) &&
    (Object.keys(puzzle.xv).length > 0 || puzzle.xvMode === "full")
  ) {
    rules.push(
      puzzle.xvMode === "full"
        ? "Full XV: X sums to 10, V sums to 5. ALL possible X/V marks shown."
        : "Partial XV: X sums to 10, V sums to 5 (not all marks shown).",
    );
  }
  return rules;
}

const ENTRY_MODES: Array<{ value: EntryMode; label: string; hint: string }> = [
  { value: "value", label: "Value", hint: "Normal digit (Z)" },
  { value: "edge", label: "Edge", hint: "Edge / corner notes (X)" },
  { value: "center", label: "Center", hint: "Center notes (C)" },
  { value: "color", label: "Color", hint: "Cell highlight color (V)" },
];

function SudokuSolvePanel(props: SudokuSolvePanelProps) {
  const { puzzle, solveState, entryMode, highlightedDigit, selectedCells } =
    props;
  const size = puzzle.size;
  const n = size * size;

  const counts = new Array<number>(size + 1).fill(0);
  for (let i = 0; i < n; i++) {
    const v = puzzle.givens[i] || solveState.values[i];
    if (v) counts[v]++;
  }

  const selCount = selectedCells.size;
  const selLabel =
    selCount === 1
      ? cellName([...selectedCells][0], size)
      : `${selCount} selected`;

  const tags = getActiveVariantTags(puzzle);
  const rules = getActiveRuleDescriptions(puzzle);

  return (
    <Stack gap="sm">
      <SimpleGrid cols={4} spacing="xs">
        <Button
          size="xs"
          variant="default"
          disabled={!props.canUndo}
          onClick={props.onUndo}
          title="Undo (Ctrl+Z)"
          leftSection={<IconArrowBackUp size={15} />}
          px="xs"
        >
          Undo
        </Button>
        <Button
          size="xs"
          variant="default"
          disabled={!props.canRedo}
          onClick={props.onRedo}
          title="Redo (Ctrl+Y)"
          leftSection={<IconArrowForwardUp size={15} />}
          px="xs"
        >
          Redo
        </Button>
        <Button
          size="xs"
          variant="light"
          loading={props.isSolving}
          onClick={props.onNextMove}
          title="Show and explain next logical move"
          leftSection={<IconBulb size={15} />}
          px="xs"
        >
          Hint
        </Button>
        <Button
          size="xs"
          variant="filled"
          loading={props.isSolving}
          onClick={props.onSolveProvable}
          title="Fill all logically provable cells (leaves ambiguous cells blank)"
          leftSection={<IconSparkles size={15} />}
          px="xs"
        >
          Solve
        </Button>
      </SimpleGrid>

      <Card withBorder padding="sm">
        <Stack gap="xs">
          <Group align="stretch" gap="xs" wrap="nowrap">
            <SimpleGrid cols={3} spacing="xs" style={{ flex: 1 }}>
              {entryMode === "color"
                ? SUDOKU_COLOR_PALETTE.slice(1).map((pal) => (
                    <Button
                      key={pal.id}
                      size="md"
                      variant="default"
                      onClick={() => props.onApplyColor(pal.id)}
                      title={`${pal.name} (${pal.id})`}
                      styles={{
                        root: {
                          backgroundColor: pal.swatch,
                          color: "#0f172a",
                          borderColor: "rgba(15, 23, 42, 0.2)",
                          fontWeight: 700,
                          fontSize: "0.75rem",
                          height: 52,
                        },
                      }}
                    >
                      {pal.name}
                    </Button>
                  ))
                : Array.from({ length: size }, (_, i) => i + 1).map((d) => {
                    const remaining = size - counts[d];
                    return (
                      <Button
                        key={d}
                        size="lg"
                        variant="default"
                        onClick={() => props.onInputDigit(d)}
                        styles={{
                          root: {
                            height: 52,
                            position: "relative",
                            opacity: remaining <= 0 ? 0.52 : 1,
                          },
                          label: {
                            fontSize: "1.35rem",
                            fontWeight: 600,
                          },
                        }}
                      >
                        {d}
                        <Text
                          component="span"
                          size="xs"
                          c="dimmed"
                          style={{
                            position: "absolute",
                            top: 3,
                            right: 6,
                            fontSize: "0.65rem",
                            fontWeight: 600,
                            lineHeight: 1,
                          }}
                        >
                          {remaining > 0 ? remaining : "✓"}
                        </Text>
                      </Button>
                    );
                  })}
            </SimpleGrid>

            <Stack gap={6} style={{ width: 78 }}>
              {ENTRY_MODES.map((m) => (
                <Button
                  key={m.value}
                  size="xs"
                  variant={entryMode === m.value ? "filled" : "default"}
                  onClick={() => props.onEntryModeChange(m.value)}
                  title={m.hint}
                  px={6}
                  style={{ flex: 1 }}
                >
                  {m.label}
                </Button>
              ))}
            </Stack>
          </Group>

          <Group grow gap="xs">
            <Button
              size="xs"
              variant="default"
              leftSection={<IconBackspace size={15} />}
              onClick={props.onClearSelected}
              title="Clear selected cell(s) (Backspace/Delete)"
            >
              Clear
            </Button>
            <Button
              size="xs"
              variant="default"
              onClick={props.onDeselect}
              title="Deselect all cells (Esc)"
            >
              Deselect
            </Button>
            <ClearButton
              label="Reset"
              confirmMessage="Reset all your entries, notes, and colors on this puzzle? You can undo this with Ctrl+Z."
              onClear={props.onResetSolve}
              buttonProps={{ size: "xs", variant: "light" }}
            />
          </Group>
        </Stack>
      </Card>

      <Card withBorder padding="sm">
        <Stack gap="xs">
          <Group justify="space-between">
            <Text size="xs" fw={700} tt="uppercase" c="dimmed">
              Highlight Digit
            </Text>
            {highlightedDigit > 0 && (
              <Button
                size="compact-xs"
                variant="subtle"
                onClick={() => props.onToggleHighlightDigit(0)}
              >
                Clear
              </Button>
            )}
          </Group>
          <Group grow gap={4}>
            {Array.from({ length: size }, (_, i) => i + 1).map((d) => (
              <Button
                key={d}
                size="xs"
                px={0}
                variant={highlightedDigit === d ? "filled" : "default"}
                onClick={() =>
                  props.onToggleHighlightDigit(highlightedDigit === d ? 0 : d)
                }
                title={`Highlight all ${d}s (values & notes)`}
              >
                {d}
              </Button>
            ))}
          </Group>
        </Stack>
      </Card>

      <Card withBorder padding="sm">
        <Stack gap="xs">
          <Group justify="space-between">
            <Text size="xs" fw={700} tt="uppercase" c="dimmed">
              Active Rules
            </Text>
            <Text size="xs" c="dimmed">
              {selLabel}
            </Text>
          </Group>
          <Group gap={4}>
            {tags.map((tag) => (
              <Badge key={tag} size="sm" variant="light">
                {tag}
              </Badge>
            ))}
          </Group>
          <List size="xs" spacing={3} c="dimmed">
            {rules.map((rule) => (
              <List.Item key={rule}>{rule}</List.Item>
            ))}
          </List>
        </Stack>
      </Card>
    </Stack>
  );
}

export default SudokuSolvePanel;
