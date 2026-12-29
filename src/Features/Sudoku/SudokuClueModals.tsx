import { useState } from "react";
import {
  Button,
  Group,
  Modal,
  NumberInput,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { IconBackspace } from "@tabler/icons-react";
import { maxSandwichSum, type GridSize } from "puzzle-lib/sudoku";

export interface SandwichTarget {
  axis: "row" | "col";
  index: number;
}

export interface QuadTarget {
  row: number;
  col: number;
}

interface SandwichClueModalProps {
  target: SandwichTarget | null;
  size: GridSize;
  initialValue: number | null;
  onSave: (axis: "row" | "col", index: number, value: number | null) => void;
  onClose: () => void;
}

export function SandwichClueModal({
  target,
  size,
  initialValue,
  onSave,
  onClose,
}: SandwichClueModalProps) {
  const targetKey = target ? `${target.axis}:${target.index}` : null;
  const [draft, setDraft] = useState<{
    key: string | null;
    value: string | number;
  }>({ key: null, value: "" });
  const input =
    draft.key === targetKey
      ? draft.value
      : initialValue !== null
        ? initialValue
        : "";
  const maxSw = maxSandwichSum(size);

  function setInput(value: string | number) {
    setDraft({ key: targetKey, value });
  }

  function handleClose() {
    setDraft({ key: null, value: "" });
    onClose();
  }

  function handleSave() {
    if (!target) return;
    const raw = typeof input === "number" ? String(input) : input.trim();
    if (raw === "") {
      onSave(target.axis, target.index, null);
      handleClose();
      return;
    }
    const val = Number(raw);
    if (Number.isNaN(val) || !Number.isInteger(val) || val < 0 || val > maxSw) {
      return;
    }
    onSave(target.axis, target.index, val);
    handleClose();
  }

  return (
    <Modal
      opened={target !== null}
      onClose={handleClose}
      title={
        target
          ? `Sandwich ${target.axis === "row" ? "Row" : "Column"} ${target.index + 1}`
          : "Sandwich Clue"
      }
      centered
      size="xs"
    >
      <Stack gap="sm">
        <Text size="xs" c="dimmed">
          Sum of digits strictly between 1 and {size} (0 to {maxSw}).
        </Text>
        <NumberInput
          min={0}
          max={maxSw}
          allowDecimal={false}
          placeholder={`0 – ${maxSw} (blank to remove)`}
          value={input}
          onChange={setInput}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSave();
            }
          }}
          data-autofocus
        />
        <Group justify="flex-end" gap="xs">
          <Button
            variant="default"
            color="red"
            onClick={() => {
              if (target) {
                onSave(target.axis, target.index, null);
              }
              handleClose();
            }}
          >
            Remove
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

interface QuadrupleClueModalProps {
  target: QuadTarget | null;
  size: GridSize;
  initialDigits: number[] | null;
  onSave: (row: number, col: number, digits: number[]) => void;
  onRemove: (row: number, col: number) => void;
  onClose: () => void;
}

export function QuadrupleClueModal({
  target,
  size,
  initialDigits,
  onSave,
  onRemove,
  onClose,
}: QuadrupleClueModalProps) {
  const targetKey = target ? `${target.row}:${target.col}` : null;
  const [draft, setDraft] = useState<{
    key: string | null;
    value: string;
    error: string | null;
  }>({ key: null, value: "", error: null });

  const input =
    draft.key === targetKey
      ? draft.value
      : initialDigits
        ? initialDigits.join("")
        : "";
  const error = draft.key === targetKey ? draft.error : null;

  function setInput(value: string) {
    setDraft({ key: targetKey, value, error: null });
  }

  function setError(nextError: string | null) {
    setDraft({ key: targetKey, value: input, error: nextError });
  }

  function handleClose() {
    setDraft({ key: null, value: "", error: null });
    onClose();
  }

  function handleSave() {
    if (!target) return;
    const raw = input.trim();
    if (raw === "") {
      onRemove(target.row, target.col);
      handleClose();
      return;
    }
    const chars = raw.replace(/[\s,]+/g, "").split("");
    const digits: number[] = [];
    for (const ch of chars) {
      const d = Number(ch);
      if (!Number.isInteger(d) || d < 1 || d > size) {
        setError(`Only digits 1–${size} are allowed.`);
        return;
      }
      digits.push(d);
    }
    if (digits.length < 1 || digits.length > 4) {
      setError("Enter between 1 and 4 digits.");
      return;
    }
    onSave(target.row, target.col, digits);
    handleClose();
  }

  return (
    <Modal
      opened={target !== null}
      onClose={handleClose}
      title={
        target
          ? `Quadruple at R${target.row + 1}C${target.col + 1}–R${target.row + 2}C${target.col + 2}`
          : "Quadruple Clue"
      }
      centered
      size="xs"
    >
      <Stack gap="sm">
        <Text size="xs" c="dimmed">
          Enter 1–4 digits (1–{size}, repeats allowed) required in the 4
          surrounding cells.
        </Text>
        <TextInput
          maxLength={12}
          placeholder="e.g. 1234 or 225"
          value={input}
          error={error}
          onChange={(e) => setInput(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSave();
            }
          }}
          data-autofocus
        />
        <Group gap={4}>
          {Array.from({ length: size }, (_, i) => i + 1).map((d) => (
            <Button
              key={d}
              size="compact-sm"
              variant="default"
              onClick={() => {
                const cur = input.replace(/[^1-9]/g, "");
                if (cur.length < 4) setInput(cur + String(d));
              }}
            >
              {d}
            </Button>
          ))}
          <Button
            size="compact-sm"
            variant="default"
            aria-label="Backspace digit"
            onClick={() => setInput(input.slice(0, -1))}
          >
            <IconBackspace size={14} />
          </Button>
        </Group>
        <Group justify="flex-end" gap="xs">
          <Button
            variant="default"
            color="red"
            onClick={() => {
              if (target) {
                onRemove(target.row, target.col);
              }
              handleClose();
            }}
          >
            Remove
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
