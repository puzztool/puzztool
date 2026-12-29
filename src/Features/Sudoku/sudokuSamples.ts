import {
  createEmptyPuzzle,
  idxOf,
  type GridSize,
  type SudokuPuzzle,
} from "puzzle-lib/sudoku";

function parseGrid(str: string, size: GridSize): number[] {
  const clean = str.replace(/[^0-9.]/g, "");
  const out = new Array<number>(size * size).fill(0);
  for (let i = 0; i < Math.min(clean.length, size * size); i++) {
    const ch = clean[i];
    out[i] = ch === "." ? 0 : Number(ch);
  }
  return out;
}

export function getSudokuSamples(): SudokuPuzzle[] {
  const classic = createEmptyPuzzle(9);
  classic.title = "Classic Starter";
  classic.author = "Sudoku Studio";
  classic.givens = parseGrid(
    "53..7...." +
      "6..195..." +
      ".98....6." +
      "8...6...3" +
      "4..8.3..1" +
      "7...2...6" +
      ".6....28." +
      "...419..5" +
      "....8..79",
    9,
  );

  const miniThermoKropki = createEmptyPuzzle(6);
  miniThermoKropki.title = "6×6 Thermo & Kropki";
  miniThermoKropki.author = "Sudoku Studio";
  miniThermoKropki.givens = parseGrid(
    "......" + "....2." + "..1..." + ".....2" + "3....." + ".4....",
    6,
  );
  miniThermoKropki.thermos = [
    [
      idxOf(0, 0, 6),
      idxOf(0, 1, 6),
      idxOf(0, 2, 6),
      idxOf(0, 3, 6),
      idxOf(0, 4, 6),
      idxOf(0, 5, 6),
    ],
    [idxOf(1, 3, 6), idxOf(1, 4, 6), idxOf(1, 5, 6)],
    [idxOf(4, 1, 6), idxOf(4, 2, 6), idxOf(4, 3, 6), idxOf(4, 4, 6)],
  ];
  miniThermoKropki.kropkiMode = "partial";
  miniThermoKropki.kropki = {
    "h:2,0": "W",
    "h:2,4": "W",
    "v:2,1": "B",
    "h:3,0": "W",
    "h:3,4": "B",
    "v:4,0": "B",
    "v:4,4": "B",
    "h:5,1": "W",
    "h:5,3": "W",
  };

  const variantShowcase = createEmptyPuzzle(9);
  variantShowcase.title = "Grand Variant Medley";
  variantShowcase.author = "Sudoku Studio";
  variantShowcase.antiKnight = true;
  variantShowcase.givens = parseGrid(
    "1..4..7.." +
      ".5..8...." +
      "..9...4.6" +
      "...5.7..." +
      "5...9...4" +
      "...2.4..." +
      "3.5...9.." +
      "....1..4." +
      "..2..5..8",
    9,
  );
  variantShowcase.thermos = [
    [idxOf(0, 0, 9), idxOf(0, 1, 9), idxOf(0, 2, 9)],
    [idxOf(2, 3, 9), idxOf(2, 4, 9), idxOf(2, 5, 9), idxOf(2, 6, 9)],
    [idxOf(8, 1, 9), idxOf(8, 2, 9), idxOf(8, 3, 9), idxOf(8, 4, 9)],
  ];
  variantShowcase.cages = [
    { cells: [idxOf(1, 0, 9), idxOf(1, 1, 9), idxOf(2, 0, 9)], sum: 16 },
    { cells: [idxOf(3, 7, 9), idxOf(3, 8, 9), idxOf(4, 8, 9)], sum: 14 },
    {
      cells: [idxOf(6, 6, 9), idxOf(6, 7, 9), idxOf(7, 7, 9), idxOf(7, 8, 9)],
      sum: 19,
    },
  ];
  variantShowcase.arrows = [
    { circle: idxOf(1, 4, 9), shaft: [idxOf(1, 3, 9), idxOf(2, 3, 9)] },
    { circle: idxOf(4, 4, 9), shaft: [idxOf(3, 3, 9), idxOf(3, 2, 9)] },
    { circle: idxOf(7, 1, 9), shaft: [idxOf(6, 1, 9), idxOf(6, 0, 9)] },
  ];
  variantShowcase.sandwichRows[0] = 35;
  variantShowcase.sandwichRows[1] = 0;
  variantShowcase.sandwichCols[2] = 11;
  variantShowcase.sandwichCols[5] = 10;
  variantShowcase.kropkiMode = "partial";
  variantShowcase.kropki = {
    "h:0,6": "W",
    "h:7,4": "B",
    "h:3,6": "W",
    "h:2,7": "W",
  };
  variantShowcase.xvMode = "partial";
  variantShowcase.xv = {
    "h:3,7": "X",
    "h:4,6": "V",
    "h:5,3": "V",
    "h:6,6": "X",
  };

  const fullXV6 = createEmptyPuzzle(6);
  fullXV6.title = "6×6 Full XV";
  fullXV6.author = "Sudoku Studio";
  fullXV6.xvMode = "full";
  const sol6 = [
    1, 2, 3, 4, 5, 6, 4, 5, 6, 1, 2, 3, 2, 3, 1, 6, 4, 5, 5, 6, 4, 3, 1, 2, 3,
    1, 2, 5, 6, 4, 6, 4, 5, 2, 3, 1,
  ];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const a = sol6[idxOf(r, c, 6)];
      if (c + 1 < 6) {
        const b = sol6[idxOf(r, c + 1, 6)];
        if (a + b === 10) fullXV6.xv[`h:${r},${c}`] = "X";
        else if (a + b === 5) fullXV6.xv[`h:${r},${c}`] = "V";
      }
      if (r + 1 < 6) {
        const b = sol6[idxOf(r + 1, c, 6)];
        if (a + b === 10) fullXV6.xv[`v:${r},${c}`] = "X";
        else if (a + b === 5) fullXV6.xv[`v:${r},${c}`] = "V";
      }
    }
  }
  fullXV6.givens = parseGrid(
    "1....." + ".....3" + "..1..." + "...3.." + "3....." + "....3.",
    6,
  );

  const miracle = createEmptyPuzzle(9);
  miracle.title = "Miracle Sudoku";
  miracle.author = "Sudoku Studio";
  miracle.antiKnight = true;
  miracle.antiKing = true;
  miracle.nonConsecutive = true;
  miracle.givens = parseGrid(
    "1........" +
      "....2...." +
      "........3" +
      "...8....." +
      "........." +
      ".....4..." +
      "......6.." +
      "........." +
      "..5......",
    9,
  );

  const linesMedley = createEmptyPuzzle(9);
  linesMedley.title = "Colored Lines & Quadruples";
  linesMedley.author = "Sudoku Studio";
  linesMedley.givens = parseGrid(
    "5.......2" +
      "..2....4." +
      "....4.5.." +
      "8...6...." +
      "4..8....." +
      "..3..4..." +
      "....3...4" +
      "2.7..9..5" +
      "3..2..1.9",
    9,
  );
  linesMedley.palindromes = [
    [
      idxOf(0, 0, 9),
      idxOf(1, 1, 9),
      idxOf(2, 2, 9),
      idxOf(3, 3, 9),
      idxOf(4, 4, 9),
    ],
  ];
  linesMedley.germanWhispers = [
    [idxOf(3, 7, 9), idxOf(4, 7, 9), idxOf(4, 8, 9), idxOf(5, 8, 9)],
  ];
  linesMedley.modularLines = [
    [
      idxOf(0, 4, 9),
      idxOf(0, 5, 9),
      idxOf(0, 6, 9),
      idxOf(0, 7, 9),
      idxOf(0, 8, 9),
    ],
  ];
  linesMedley.regionSumLines = [
    [idxOf(5, 3, 9), idxOf(6, 3, 9), idxOf(6, 4, 9), idxOf(7, 4, 9)],
  ];
  linesMedley.renbans = [
    [idxOf(5, 0, 9), idxOf(6, 0, 9), idxOf(6, 1, 9), idxOf(7, 1, 9)],
  ];
  linesMedley.parityLines = [
    [
      idxOf(1, 0, 9),
      idxOf(2, 0, 9),
      idxOf(3, 0, 9),
      idxOf(3, 1, 9),
      idxOf(4, 1, 9),
    ],
  ];
  linesMedley.tenLines = [
    [idxOf(0, 2, 9), idxOf(0, 3, 9), idxOf(1, 3, 9), idxOf(1, 4, 9)],
  ];
  linesMedley.quadruples = [
    { row: 1, col: 6, digits: [3, 4, 5, 6] },
    { row: 6, col: 3, digits: [1, 3, 4, 5] },
  ];

  const ambiguousDemo = createEmptyPuzzle(6);
  ambiguousDemo.title = "Ambiguity Test (Provable Only)";
  ambiguousDemo.author = "Sudoku Studio";
  ambiguousDemo.givens = parseGrid(
    "..3.56" + ".56.23" + "23.5.4" + "5.423." + "31.64." + "645.12",
    6,
  );

  return [
    classic,
    miniThermoKropki,
    variantShowcase,
    fullXV6,
    miracle,
    linesMedley,
    ambiguousDemo,
  ];
}
