import { combineReducers } from "redux";
import { persistReducer, type PersistedState } from "redux-persist";
import storageModule from "redux-persist/lib/storage";
import cipherReducer from "../Features/Cipher/cipherReducer";
import encodingReducer from "../Features/Encoding/encodingReducer";
import resistorReducer from "../Features/Resistor/resistorSlice";
import sudokuReducer from "../Features/Sudoku/sudokuSlice";
import wordSearchReducer from "../Features/WordSearch/wordSearchSlice";

// Vite 7+ (Rolldown) CJS interop: module.exports is the default, so we may
// need to unwrap the .default property to get the actual storage engine.
type StorageWithDefault = typeof storageModule & {
  default?: typeof storageModule;
};
const storage = (storageModule as StorageWithDefault).default ?? storageModule;

const cipherPersistConfig = {
  key: "cipher",
  storage,
};

const encodingPersistConfig = {
  key: "encoding",
  storage,
};

// Backfill sameParityLines for persisted state saved before that variant was added.
export function migrateSudokuState(
  state: PersistedState,
): Promise<PersistedState> {
  if (!state) return Promise.resolve(state);
  const s = state as PersistedState & {
    puzzle?: Record<string, unknown>;
  };
  if (
    s.puzzle &&
    typeof s.puzzle === "object" &&
    !Array.isArray(s.puzzle.sameParityLines)
  ) {
    return Promise.resolve({
      ...s,
      puzzle: {
        ...s.puzzle,
        sameParityLines: [],
      },
    });
  }
  return Promise.resolve(state);
}

const sudokuPersistConfig = {
  key: "sudoku",
  version: 1,
  storage,
  blacklist: ["solveUndo", "solveRedo", "createUndo", "createRedo"],
  migrate: migrateSudokuState,
};

const createRootReducer = () =>
  combineReducers({
    cipher: persistReducer(cipherPersistConfig, cipherReducer),
    encoding: persistReducer(encodingPersistConfig, encodingReducer),
    resistor: resistorReducer,
    sudoku: persistReducer(sudokuPersistConfig, sudokuReducer),
    wordSearch: wordSearchReducer,
  });

export type RootState = ReturnType<ReturnType<typeof createRootReducer>>;
export default createRootReducer;
