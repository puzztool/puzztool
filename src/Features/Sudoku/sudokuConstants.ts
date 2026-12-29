export type EntryMode = "value" | "edge" | "center" | "color";

export type LineTool =
  | "palindrome"
  | "parity"
  | "sameparity"
  | "whisper"
  | "renban"
  | "modular"
  | "regionsum"
  | "tenline";

export type EdgeTool = "kropki-w" | "kropki-b" | "xv-x" | "xv-v";

export type CreateTool =
  | "given"
  | "thermo"
  | "cage"
  | "arrow"
  | "quadruple"
  | "sandwich"
  | EdgeTool
  | LineTool;

export type LineProp =
  | "palindromes"
  | "parityLines"
  | "sameParityLines"
  | "germanWhispers"
  | "renbans"
  | "modularLines"
  | "regionSumLines"
  | "tenLines";

export interface SudokuDisplaySettings {
  autoEliminate: boolean;
  highlightConflicts: boolean;
  highlightReachable: boolean;
  highlightSameDigit: boolean;
  highlightDigitInNotes: boolean;
}

export interface ColorPaletteEntry {
  id: number;
  name: string;
  hex: string;
  swatch: string;
}

export const SUDOKU_COLOR_PALETTE: readonly ColorPaletteEntry[] = [
  { id: 0, name: "None", hex: "transparent", swatch: "#ffffff" },
  { id: 1, name: "Sky", hex: "rgba(135, 195, 255, 0.48)", swatch: "#87c3ff" },
  { id: 2, name: "Mint", hex: "rgba(126, 224, 168, 0.48)", swatch: "#7ee0a8" },
  {
    id: 3,
    name: "Butter",
    hex: "rgba(255, 224, 115, 0.54)",
    swatch: "#ffe073",
  },
  { id: 4, name: "Peach", hex: "rgba(255, 178, 128, 0.50)", swatch: "#ffb280" },
  { id: 5, name: "Rose", hex: "rgba(252, 146, 164, 0.48)", swatch: "#fc92a4" },
  {
    id: 6,
    name: "Lavender",
    hex: "rgba(196, 164, 255, 0.48)",
    swatch: "#c4a4ff",
  },
  { id: 7, name: "Teal", hex: "rgba(102, 214, 214, 0.46)", swatch: "#66d6d6" },
  { id: 8, name: "Slate", hex: "rgba(168, 179, 194, 0.50)", swatch: "#a8b3c2" },
  {
    id: 9,
    name: "Crimson",
    hex: "rgba(220, 76, 86, 0.40)",
    swatch: "#dc4c56",
  },
];

export interface LineToolMeta {
  prop: LineProp;
  label: string;
  shortLabel: string;
  chipPrefix: string;
  swatch: string;
}

export const LINE_TOOL_META: Record<LineTool, LineToolMeta> = {
  palindrome: {
    prop: "palindromes",
    label: "Palindrome",
    shortLabel: "Palindrome",
    chipPrefix: "◫",
    swatch: "#9ca3af",
  },
  parity: {
    prop: "parityLines",
    label: "Alternating Parity line",
    shortLabel: "Alt. Parity",
    chipPrefix: "🟡",
    swatch: "#eab308",
  },
  sameparity: {
    prop: "sameParityLines",
    label: "Parity line",
    shortLabel: "Parity",
    chipPrefix: "🟤",
    swatch: "#b8895a",
  },
  whisper: {
    prop: "germanWhispers",
    label: "German Whispers line",
    shortLabel: "Whispers",
    chipPrefix: "🟢",
    swatch: "#22c55e",
  },
  renban: {
    prop: "renbans",
    label: "Renban line",
    shortLabel: "Renban",
    chipPrefix: "🟣",
    swatch: "#d946ef",
  },
  modular: {
    prop: "modularLines",
    label: "Modular line",
    shortLabel: "Modular",
    chipPrefix: "🔵",
    swatch: "#2563eb",
  },
  regionsum: {
    prop: "regionSumLines",
    label: "Region Sum line",
    shortLabel: "Region Sum",
    chipPrefix: "🔷",
    swatch: "#06b6d4",
  },
  tenline: {
    prop: "tenLines",
    label: "10-Line",
    shortLabel: "10-Line",
    chipPrefix: "⑩",
    swatch: "#64748b",
  },
};

export const LINE_TOOLS: readonly LineTool[] = [
  "palindrome",
  "parity",
  "sameparity",
  "whisper",
  "renban",
  "modular",
  "regionsum",
  "tenline",
];

export const PATH_TOOLS: ReadonlySet<CreateTool> = new Set<CreateTool>([
  "thermo",
  "arrow",
  ...LINE_TOOLS,
]);

export const EDGE_TOOLS: ReadonlySet<CreateTool> = new Set<CreateTool>([
  "kropki-w",
  "kropki-b",
  "xv-x",
  "xv-v",
]);

export const CREATE_TOOL_HELP: Record<CreateTool, string> = {
  given:
    "Select cell(s) and type digits (or tap the keypad below the board) to set locked given clues.",
  thermo:
    "Drag from bulb to tip across adjacent cells. Click a bulb to remove a thermometer.",
  cage: "Drag across cells to outline a Killer cage, then enter its target sum below the board.",
  arrow:
    "Drag from the circle cell along the arrow shaft cells. Click a circle to remove.",
  quadruple:
    "Click an interior 4-cell intersection to set or edit Quadruple digits (1–4 digits).",
  "kropki-w":
    "Click the edge between two adjacent cells to toggle a White Kropki dot (consecutive digits).",
  "kropki-b":
    "Click the edge between two adjacent cells to toggle a Black Kropki dot (1:2 ratio).",
  "xv-x":
    "Click the edge between two adjacent cells to toggle an X (sum = 10).",
  "xv-v": "Click the edge between two adjacent cells to toggle a V (sum = 5).",
  sandwich:
    "Click any + slot along the top or left edges outside the grid to set Sandwich sums.",
  palindrome:
    "Drag across adjacent cells to draw a gray Palindrome line (reads same forwards & backwards). Click a line to remove.",
  parity:
    "Drag across adjacent cells to draw a yellow Alternating Parity line (odd/even alternate). Click a line to remove.",
  sameparity:
    "Drag across adjacent cells to draw a light brown Parity line (all digits share the same odd/even parity). Click a line to remove.",
  whisper:
    "Drag across adjacent cells to draw a green German Whispers line (adjacent diff ≥ 5). Click a line to remove.",
  renban:
    "Drag across adjacent cells to draw a magenta Renban line (consecutive non-repeating digits). Click a line to remove.",
  modular:
    "Drag across adjacent cells to draw a blue Modular line (every 3 cells have distinct mod-3 values). Click a line to remove.",
  regionsum:
    "Drag across box borders to draw a Region Sum line (each box segment sums equally). Click a line to remove.",
  tenline:
    "Drag across adjacent cells to draw a 10-Line (divides into segments summing to 10). Click a line to remove.",
};

export const DEFAULT_SUDOKU_SETTINGS: SudokuDisplaySettings = {
  autoEliminate: true,
  highlightConflicts: true,
  highlightReachable: true,
  highlightSameDigit: true,
  highlightDigitInNotes: true,
};
