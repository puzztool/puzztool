import { useEffect, useRef } from "react";
import {
  SudokuBoardView,
  type SudokuBoardCallbacks,
  type SudokuBoardState,
} from "./SudokuBoardView";
import styles from "./SudokuBoard.module.scss";

interface SudokuBoardProps {
  state: SudokuBoardState;
  callbacks: SudokuBoardCallbacks;
}

function SudokuBoard({ state, callbacks }: SudokuBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<SudokuBoardView | null>(null);
  const initialCallbacksRef = useRef(callbacks);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    // Mount/destroy once; callback and state updates flow through the effects below.
    const view = new SudokuBoardView(el, initialCallbacksRef.current);
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    viewRef.current?.setCallbacks(callbacks);
  }, [callbacks]);

  useEffect(() => {
    viewRef.current?.render(state);
  }, [state]);

  return <div ref={containerRef} className={styles.boardContainer} />;
}

export default SudokuBoard;
