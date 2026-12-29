import { useState } from "react";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  CloseButton,
  Divider,
  Group,
  Modal,
  NumberInput,
  ScrollArea,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconBackspace,
  IconCheck,
  IconPlayerPlay,
  IconX,
} from "@tabler/icons-react";
import {
  cellName,
  isKropkiActive,
  isXvActive,
  type GridSize,
  type KropkiMode,
  type SolveProvableResult,
  type SudokuPuzzle,
  type XvMode,
} from "puzzle-lib/sudoku";
import ClearButton from "../../Common/ClearButton";
import {
  CREATE_TOOL_HELP,
  LINE_TOOL_META,
  LINE_TOOLS,
  type CreateTool,
  type LineTool,
} from "./sudokuConstants";
import { hasBoardContent } from "./sudokuSlice";

interface SudokuCreateInputBarProps {
  size: GridSize;
  createTool: CreateTool;
  draftCageCells: number[];
  className?: string;
  onInputGiven: (digit: number) => void;
  onClearSelectedGiven: () => void;
  onSaveCage: (sum: number | null) => void;
  onCancelCage: () => void;
}

export function SudokuCreateInputBar(props: SudokuCreateInputBarProps) {
  const { size, createTool, draftCageCells, className } = props;
  const resetKey = `${createTool}:${size}`;
  const [cageSumDraft, setCageSumDraft] = useState<{
    key: string;
    value: string | number;
  }>({ key: resetKey, value: "" });
  const cageSum = cageSumDraft.key === resetKey ? cageSumDraft.value : "";
  const setCageSum = (value: string | number) =>
    setCageSumDraft({ key: resetKey, value });

  const maxCageSum = (size * (size + 1)) / 2;

  function handleSaveCage() {
    if (draftCageCells.length === 0) return;
    const parsed =
      typeof cageSum === "number"
        ? cageSum
        : cageSum.trim() === ""
          ? null
          : Number(cageSum);
    if (
      parsed !== null &&
      (!Number.isInteger(parsed) || parsed < 1 || parsed > maxCageSum)
    ) {
      return;
    }
    props.onSaveCage(parsed);
    setCageSum("");
  }

  if (createTool === "given") {
    return (
      <Card withBorder padding="xs" className={className}>
        <Group grow gap={4}>
          {Array.from({ length: size }, (_, i) => i + 1).map((d) => (
            <Button
              key={d}
              size="sm"
              px={0}
              variant="default"
              onClick={() => props.onInputGiven(d)}
            >
              {d}
            </Button>
          ))}
          <Button
            size="sm"
            px={0}
            variant="default"
            onClick={props.onClearSelectedGiven}
            title="Clear given"
            aria-label="Clear given"
          >
            <IconBackspace size={16} />
          </Button>
        </Group>
      </Card>
    );
  }

  if (createTool === "cage") {
    return (
      <Card withBorder padding="xs" className={className}>
        <Stack gap={6}>
          <Text size="xs" c="dimmed">
            {draftCageCells.length > 0
              ? `Selected ${draftCageCells.length} cell${draftCageCells.length === 1 ? "" : "s"}: ${draftCageCells.map((c) => cellName(c, size)).join(", ")}`
              : "Drag cells on the board to outline a Killer cage"}
          </Text>
          <Group gap="xs" align="flex-end">
            <NumberInput
              size="xs"
              placeholder="Sum (optional)"
              aria-label="Killer cage sum"
              min={1}
              max={maxCageSum}
              allowDecimal={false}
              value={cageSum}
              onChange={setCageSum}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSaveCage();
                }
              }}
              style={{ flex: 1 }}
            />
            <Button
              size="xs"
              disabled={draftCageCells.length === 0}
              onClick={handleSaveCage}
            >
              Add Cage
            </Button>
            <Button
              size="xs"
              variant="default"
              onClick={() => {
                setCageSum("");
                props.onCancelCage();
              }}
            >
              Cancel
            </Button>
          </Group>
        </Stack>
      </Card>
    );
  }

  return null;
}

interface SudokuCreatePanelProps {
  puzzle: SudokuPuzzle;
  hasSolveProgress: boolean;
  createTool: CreateTool;
  canUndo: boolean;
  canRedo: boolean;
  isVerifying: boolean;
  verifyResult: SolveProvableResult | null;
  onChangeGridSize: (size: GridSize) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearBoard: () => void;
  onTitleChange: (title: string) => void;
  onAuthorChange: (author: string) => void;
  onSelectTool: (tool: CreateTool) => void;
  onToggleGlobalRule: (
    rule: "antiKnight" | "antiKing" | "nonConsecutive",
    value: boolean,
  ) => void;
  onKropkiModeChange: (mode: KropkiMode) => void;
  onXvModeChange: (mode: XvMode) => void;
  onRemoveThermo: (index: number) => void;
  onRemoveCage: (index: number) => void;
  onRemoveArrow: (index: number) => void;
  onRemoveQuadruple: (index: number) => void;
  onRemoveLine: (tool: LineTool, index: number) => void;
  onClearKropki: () => void;
  onClearXv: () => void;
  onClearSandwiches: () => void;
  onVerify: () => void;
  onStartSolving: () => void;
}

const CLUE_TOOLS: Array<{ tool: CreateTool; label: string; icon: string }> = [
  { tool: "given", label: "Givens", icon: "#" },
  { tool: "cage", label: "Killer", icon: "⬚" },
  { tool: "quadruple", label: "Quadruple", icon: "⊕" },
  { tool: "kropki-w", label: "White Kropki", icon: "○" },
  { tool: "kropki-b", label: "Black Kropki", icon: "●" },
  { tool: "xv-x", label: "X (10)", icon: "X" },
  { tool: "xv-v", label: "V (5)", icon: "V" },
  { tool: "sandwich", label: "Sandwich", icon: "🥪" },
];

function formatVerifyMessage(result: SolveProvableResult): string {
  if (result.status === "conflict" || result.status === "unsolvable") {
    return result.message ?? "Puzzle has no valid solution.";
  }
  if (result.status === "already_solved") {
    return result.message ?? "The puzzle is already completely solved!";
  }
  if (result.unique) {
    return `Unique solution verified! All ${result.totalEmpty ?? 0} empty cells are logically deducible.`;
  }
  if (result.timedOut) {
    const unchecked = result.uncheckedCount ?? 0;
    if (result.ambiguousCount > 0) {
      return `Multiple solutions exist (search timed out): ${result.solvedCells.length} of ${result.totalEmpty ?? 0} empty cells forced, ${result.ambiguousCount} ambiguous, ${unchecked} unchecked.`;
    }
    return (
      result.message ??
      `Search timed out before verifying uniqueness: ${result.solvedCells.length} of ${result.totalEmpty ?? 0} empty cells forced (${unchecked} unchecked).`
    );
  }
  return `Multiple solutions exist: ${result.solvedCells.length} of ${result.totalEmpty ?? 0} empty cells are uniquely forced (${result.ambiguousCount} ambiguous).`;
}

function SudokuCreatePanel(props: SudokuCreatePanelProps) {
  const { puzzle, createTool, verifyResult } = props;
  const size = puzzle.size;

  const [pendingSize, setPendingSize] = useState<GridSize | null>(null);

  function handleSizeSelect(raw: string) {
    const nextSize: GridSize = raw === "6" ? 6 : 9;
    if (nextSize === size) return;
    if (hasBoardContent(puzzle) || props.hasSolveProgress) {
      setPendingSize(nextSize);
    } else {
      props.onChangeGridSize(nextSize);
    }
  }

  function handleConfirmResize() {
    if (pendingSize !== null) {
      props.onChangeGridSize(pendingSize);
      setPendingSize(null);
    }
  }

  const kropkiCount = isKropkiActive(puzzle)
    ? Object.keys(puzzle.kropki).length
    : 0;
  const xvCount = isXvActive(puzzle) ? Object.keys(puzzle.xv).length : 0;
  const sandwichCount =
    puzzle.sandwichRows.filter((v) => v !== null).length +
    puzzle.sandwichCols.filter((v) => v !== null).length;

  const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  puzzle.thermos.forEach((t, i) => {
    chips.push({
      key: `th-${i}`,
      label: `🌡 ${cellName(t[0], size)} (${t.length})`,
      onRemove: () => props.onRemoveThermo(i),
    });
  });
  puzzle.cages.forEach((c, i) => {
    chips.push({
      key: `cg-${i}`,
      label: `⬚ ${c.sum ?? "∅"} (${c.cells.length}c)`,
      onRemove: () => props.onRemoveCage(i),
    });
  });
  puzzle.arrows.forEach((a, i) => {
    chips.push({
      key: `ar-${i}`,
      label: `⟿ ${cellName(a.circle, size)} (${a.shaft.length})`,
      onRemove: () => props.onRemoveArrow(i),
    });
  });
  puzzle.quadruples.forEach((q, i) => {
    chips.push({
      key: `qd-${i}`,
      label: `⊕ {${q.digits.join(",")}}`,
      onRemove: () => props.onRemoveQuadruple(i),
    });
  });
  for (const tool of LINE_TOOLS) {
    const meta = LINE_TOOL_META[tool];
    puzzle[meta.prop].forEach((line, i) => {
      chips.push({
        key: `${tool}-${i}`,
        label: `${meta.chipPrefix} ${cellName(line[0], size)} (${line.length})`,
        onRemove: () => props.onRemoveLine(tool, i),
      });
    });
  }
  if (kropkiCount > 0) {
    chips.push({
      key: "kropki-all",
      label: `●○ ${kropkiCount} Kropki`,
      onRemove: props.onClearKropki,
    });
  }
  if (xvCount > 0) {
    chips.push({
      key: "xv-all",
      label: `XV ${xvCount} marks`,
      onRemove: props.onClearXv,
    });
  }
  if (sandwichCount > 0) {
    chips.push({
      key: "sw-all",
      label: `🥪 ${sandwichCount} Sandwich`,
      onRemove: props.onClearSandwiches,
    });
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between" wrap="wrap" gap="xs">
        <SegmentedControl
          size="xs"
          value={String(size)}
          onChange={handleSizeSelect}
          data={[
            { label: "9×9 (3×3)", value: "9" },
            { label: "6×6 (2×3)", value: "6" },
          ]}
          aria-label="Grid Size"
        />
        <Group gap={6}>
          <Tooltip label="Undo (Ctrl+Z)">
            <ActionIcon
              variant="default"
              size="md"
              disabled={!props.canUndo}
              onClick={props.onUndo}
              aria-label="Undo create action"
            >
              <IconArrowBackUp size={16} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Redo (Ctrl+Y)">
            <ActionIcon
              variant="default"
              size="md"
              disabled={!props.canRedo}
              onClick={props.onRedo}
              aria-label="Redo create action"
            >
              <IconArrowForwardUp size={16} />
            </ActionIcon>
          </Tooltip>
          <ClearButton
            label="Clear"
            confirmMessage="Clear all givens, constraints, and any solve progress on this puzzle? You can undo this with Ctrl+Z."
            onClear={props.onClearBoard}
            buttonProps={{
              size: "xs",
              variant: "light",
              leftSection: <IconX size={14} />,
            }}
          />
        </Group>
      </Group>

      <Card withBorder padding="sm">
        <SimpleGrid cols={2} spacing="xs">
          <TextInput
            size="xs"
            label="Title"
            placeholder="Untitled Puzzle"
            maxLength={80}
            value={puzzle.title}
            onChange={(e) => props.onTitleChange(e.currentTarget.value)}
          />
          <TextInput
            size="xs"
            label="Author"
            placeholder="Your name"
            maxLength={60}
            value={puzzle.author}
            onChange={(e) => props.onAuthorChange(e.currentTarget.value)}
          />
        </SimpleGrid>
      </Card>

      <Card withBorder padding="sm">
        <Stack gap="xs">
          <Text size="xs" fw={700} tt="uppercase" c="dimmed">
            Drawing &amp; Clue Tools
          </Text>

          <Text size="xs" fw={600} c="dimmed">
            Clues, Dots &amp; Markers
          </Text>
          <SimpleGrid cols={3} spacing={6}>
            {CLUE_TOOLS.map((item) => (
              <Button
                key={item.tool}
                size="compact-sm"
                variant={createTool === item.tool ? "filled" : "default"}
                onClick={() => props.onSelectTool(item.tool)}
                px={6}
                styles={{ label: { fontSize: "0.75rem", gap: 4 } }}
              >
                <span aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </Button>
            ))}
          </SimpleGrid>

          <Text size="xs" fw={600} c="dimmed" mt={2}>
            Lines
          </Text>
          <SimpleGrid cols={3} spacing={6}>
            <Button
              size="compact-sm"
              variant={createTool === "thermo" ? "filled" : "default"}
              onClick={() => props.onSelectTool("thermo")}
              px={6}
              styles={{ label: { fontSize: "0.75rem", gap: 4 } }}
            >
              <span aria-hidden="true">🌡</span>
              <span>Thermo</span>
            </Button>
            <Button
              size="compact-sm"
              variant={createTool === "arrow" ? "filled" : "default"}
              onClick={() => props.onSelectTool("arrow")}
              px={6}
              styles={{ label: { fontSize: "0.75rem", gap: 4 } }}
            >
              <span aria-hidden="true">⟿</span>
              <span>Arrow</span>
            </Button>
            {LINE_TOOLS.map((tool) => {
              const meta = LINE_TOOL_META[tool];
              return (
                <Button
                  key={tool}
                  size="compact-sm"
                  variant={createTool === tool ? "filled" : "default"}
                  onClick={() => props.onSelectTool(tool)}
                  px={6}
                  styles={{ label: { fontSize: "0.75rem", gap: 5 } }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: "inline-block",
                      width: 12,
                      height: 5,
                      borderRadius: 999,
                      background: meta.swatch,
                      flexShrink: 0,
                    }}
                  />
                  <span>{meta.shortLabel}</span>
                </Button>
              );
            })}
          </SimpleGrid>

          <Text size="xs" c="dimmed">
            {CREATE_TOOL_HELP[createTool]}
          </Text>
        </Stack>
      </Card>

      <Card withBorder padding="sm">
        <Stack gap="xs">
          <Text size="xs" fw={700} tt="uppercase" c="dimmed">
            Global Variant Rules
          </Text>

          <Switch
            size="sm"
            label="Anti-Knight"
            description="Same digit cannot be a knight's move apart"
            checked={puzzle.antiKnight}
            onChange={(e) =>
              props.onToggleGlobalRule("antiKnight", e.currentTarget.checked)
            }
          />
          <Switch
            size="sm"
            label="Anti-King"
            description="Same digit cannot be a king's move apart (including diagonally)"
            checked={puzzle.antiKing}
            onChange={(e) =>
              props.onToggleGlobalRule("antiKing", e.currentTarget.checked)
            }
          />
          <Switch
            size="sm"
            label="Nonconsecutive"
            description="Orthogonally adjacent cells cannot contain consecutive digits"
            checked={puzzle.nonConsecutive}
            onChange={(e) =>
              props.onToggleGlobalRule(
                "nonConsecutive",
                e.currentTarget.checked,
              )
            }
          />

          <Divider />

          <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
            <div>
              <Text size="sm" fw={500}>
                Kropki Dots
              </Text>
              <Text size="xs" c="dimmed">
                {puzzle.kropkiMode === "full"
                  ? "Full Kropki: ALL dots given (absence forbids consecutive & 1:2)"
                  : puzzle.kropkiMode === "partial"
                    ? "Partial Kropki: only shown dots constrain"
                    : "None: no Kropki dot constraints"}
              </Text>
            </div>
            <SegmentedControl
              size="xs"
              value={puzzle.kropkiMode}
              onChange={(val) => props.onKropkiModeChange(val as KropkiMode)}
              data={[
                { label: "None", value: "none" },
                { label: "Partial", value: "partial" },
                { label: "Full", value: "full" },
              ]}
              aria-label="Kropki mode"
            />
          </Group>

          <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
            <div>
              <Text size="sm" fw={500}>
                XV Pairs
              </Text>
              <Text size="xs" c="dimmed">
                {puzzle.xvMode === "full"
                  ? "Full XV: ALL X/V given (absence forbids sum 10 or 5)"
                  : puzzle.xvMode === "partial"
                    ? "Partial XV: only shown X/V constrain"
                    : "None: no XV pair constraints"}
              </Text>
            </div>
            <SegmentedControl
              size="xs"
              value={puzzle.xvMode}
              onChange={(val) => props.onXvModeChange(val as XvMode)}
              data={[
                { label: "None", value: "none" },
                { label: "Partial", value: "partial" },
                { label: "Full", value: "full" },
              ]}
              aria-label="XV mode"
            />
          </Group>
        </Stack>
      </Card>

      <Card withBorder padding="sm">
        <Stack gap="xs">
          <Text size="xs" fw={700} tt="uppercase" c="dimmed">
            Placed Constraints
          </Text>
          {chips.length === 0 ? (
            <Text size="xs" c="dimmed">
              No variant constraints added yet.
            </Text>
          ) : (
            <ScrollArea.Autosize mah={120}>
              <Group gap={6}>
                {chips.map((chip) => (
                  <Badge
                    key={chip.key}
                    variant="light"
                    color="gray"
                    pr={4}
                    rightSection={
                      <CloseButton
                        size="xs"
                        aria-label={`Remove ${chip.label}`}
                        onClick={chip.onRemove}
                      />
                    }
                  >
                    {chip.label}
                  </Badge>
                ))}
              </Group>
            </ScrollArea.Autosize>
          )}
        </Stack>
      </Card>

      <Group grow gap="xs">
        <Button
          size="sm"
          variant="default"
          loading={props.isVerifying}
          leftSection={<IconCheck size={16} />}
          onClick={props.onVerify}
        >
          Check Solvability
        </Button>
        <Button
          size="sm"
          variant="filled"
          rightSection={<IconPlayerPlay size={16} />}
          onClick={props.onStartSolving}
        >
          Start Solving
        </Button>
      </Group>

      {verifyResult && (
        <Alert
          color={
            verifyResult.status === "conflict" ||
            verifyResult.status === "unsolvable"
              ? "red"
              : verifyResult.status === "already_solved" || verifyResult.unique
                ? "green"
                : "yellow"
          }
          p="xs"
        >
          <Text size="xs" fw={600}>
            {formatVerifyMessage(verifyResult)}
          </Text>
        </Alert>
      )}

      <Modal
        opened={pendingSize !== null}
        onClose={() => setPendingSize(null)}
        title="Switch grid size"
        centered
      >
        <Text size="sm" mb="lg">
          Switch grid to {pendingSize}×{pendingSize}? This will clear the
          current board and any solve progress. You can undo this with Ctrl+Z.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setPendingSize(null)}>
            Cancel
          </Button>
          <Button color="red" onClick={handleConfirmResize}>
            Switch size
          </Button>
        </Group>
      </Modal>
    </Stack>
  );
}

export default SudokuCreatePanel;
