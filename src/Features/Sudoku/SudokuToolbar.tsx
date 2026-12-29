import {
  ActionIcon,
  Button,
  Divider,
  Group,
  Kbd,
  Menu,
  Popover,
  Stack,
  Switch,
  Text,
  Tooltip,
} from "@mantine/core";
import {
  IconAdjustments,
  IconCheck,
  IconChevronDown,
  IconShare,
} from "@tabler/icons-react";
import type { SudokuPuzzle } from "puzzle-lib/sudoku";
import type { SudokuDisplaySettings } from "./sudokuConstants";
import styles from "./SudokuWorkspace.module.scss";

interface SudokuToolbarProps {
  samples: SudokuPuzzle[];
  copied: boolean;
  settings: SudokuDisplaySettings;
  onLoadSample: (sample: SudokuPuzzle) => void;
  onShare: () => void;
  onUpdateSettings: (patch: Partial<SudokuDisplaySettings>) => void;
}

function SudokuToolbar({
  samples,
  copied,
  settings,
  onLoadSample,
  onShare,
  onUpdateSettings,
}: SudokuToolbarProps) {
  return (
    <Group gap="xs">
      <Menu shadow="md" width={260} position="bottom-end">
        <Menu.Target>
          <Button
            size="xs"
            variant="default"
            rightSection={<IconChevronDown size={14} />}
          >
            Samples
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          {samples.map((sample) => (
            <Menu.Item key={sample.title} onClick={() => onLoadSample(sample)}>
              <Group justify="space-between" gap="xs" wrap="nowrap">
                <Text size="sm">{sample.title}</Text>
                <Text size="xs" c="dimmed">
                  {sample.size}×{sample.size}
                </Text>
              </Group>
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>

      <Tooltip label="Link copied!" opened={copied} color="teal" withArrow>
        <Button
          size="xs"
          variant="light"
          leftSection={
            copied ? <IconCheck size={14} /> : <IconShare size={14} />
          }
          onClick={onShare}
        >
          {copied ? "Copied" : "Share"}
        </Button>
      </Tooltip>

      <Popover width={320} position="bottom-end" withArrow shadow="md">
        <Popover.Target>
          <Tooltip label="Board options & shortcuts">
            <ActionIcon
              variant="default"
              size="md"
              aria-label="Board options and shortcuts"
            >
              <IconAdjustments size={16} />
            </ActionIcon>
          </Tooltip>
        </Popover.Target>
        <Popover.Dropdown>
          <Stack gap="xs">
            <Text size="xs" fw={700} tt="uppercase" c="dimmed">
              Board Options
            </Text>
            <Switch
              size="xs"
              label="Auto-eliminate pencil marks"
              checked={settings.autoEliminate}
              onChange={(e) =>
                onUpdateSettings({ autoEliminate: e.currentTarget.checked })
              }
            />
            <Switch
              size="xs"
              label="Highlight errors & conflicts"
              checked={settings.highlightConflicts}
              onChange={(e) =>
                onUpdateSettings({
                  highlightConflicts: e.currentTarget.checked,
                })
              }
            />
            <Switch
              size="xs"
              label="Highlight reachable cells"
              checked={settings.highlightReachable}
              onChange={(e) =>
                onUpdateSettings({
                  highlightReachable: e.currentTarget.checked,
                })
              }
            />
            <Switch
              size="xs"
              label="Highlight matching digits"
              checked={settings.highlightSameDigit}
              onChange={(e) =>
                onUpdateSettings({
                  highlightSameDigit: e.currentTarget.checked,
                })
              }
            />
            <Switch
              size="xs"
              label="Include pencil marks in highlight"
              checked={settings.highlightDigitInNotes}
              onChange={(e) =>
                onUpdateSettings({
                  highlightDigitInNotes: e.currentTarget.checked,
                })
              }
            />

            <Divider my={2} />
            <Text size="xs" fw={700} tt="uppercase" c="dimmed">
              Keyboard Shortcuts
            </Text>
            <div className={styles.shortcutGrid}>
              <div>
                <Kbd size="xs">1</Kbd>–<Kbd size="xs">9</Kbd>
              </div>
              <div>Enter digit in active mode</div>
              <div>
                <Kbd size="xs">Shift</Kbd>+<Kbd size="xs">1–9</Kbd>
              </div>
              <div>Toggle edge mark</div>
              <div>
                <Kbd size="xs">Ctrl</Kbd>/<Kbd size="xs">Alt</Kbd>+
                <Kbd size="xs">1–9</Kbd>
              </div>
              <div>Toggle center mark</div>
              <div>
                <Kbd size="xs">Z</Kbd> <Kbd size="xs">X</Kbd>{" "}
                <Kbd size="xs">C</Kbd> <Kbd size="xs">V</Kbd>
              </div>
              <div>Value / Edge / Center / Color</div>
              <div>
                <Kbd size="xs">Arrows</Kbd>
              </div>
              <div>Move cell (Shift extends)</div>
              <div>
                <Kbd size="xs">Backspace</Kbd>
              </div>
              <div>Clear cell value / notes / color</div>
              <div>
                <Kbd size="xs">Ctrl+Z</Kbd> / <Kbd size="xs">Ctrl+Y</Kbd>
              </div>
              <div>Undo / Redo</div>
            </div>
          </Stack>
        </Popover.Dropdown>
      </Popover>
    </Group>
  );
}

export default SudokuToolbar;
