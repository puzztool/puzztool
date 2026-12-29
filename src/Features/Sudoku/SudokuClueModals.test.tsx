import { fireEvent, render, screen } from "@/test-utils";
import { describe, expect, it, vi } from "vitest";
import { QuadrupleClueModal, SandwichClueModal } from "./SudokuClueModals";
import { SudokuCreateInputBar } from "./SudokuCreatePanel";

describe("SudokuClueModals and SudokuCreateInputBar", () => {
  it("validates, saves, and removes sandwich clues", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(
      <SandwichClueModal
        target={{ axis: "row", index: 2 }}
        size={6}
        initialValue={null}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    const input = screen.getByPlaceholderText("0 – 14 (blank to remove)");
    fireEvent.change(input, { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("row", 2, 9);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onSave).toHaveBeenLastCalledWith("row", 2, null);
  });

  it("validates, saves, and removes quadruple clues", () => {
    const onSave = vi.fn();
    const onRemove = vi.fn();
    const onClose = vi.fn();
    render(
      <QuadrupleClueModal
        target={{ row: 0, col: 1 }}
        size={6}
        initialDigits={[1, 2]}
        onSave={onSave}
        onRemove={onRemove}
        onClose={onClose}
      />,
    );

    const input = screen.getByPlaceholderText("e.g. 1234 or 225");
    fireEvent.change(input, { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Only digits 1–6 are allowed.")).toBeDefined();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter between 1 and 4 digits.")).toBeDefined();

    fireEvent.change(input, { target: { value: "2 5, 5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(0, 1, [2, 5, 5]);

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledWith(0, 1);
  });

  it("validates Killer cage sum bounds and cancels draft cages", () => {
    const onSaveCage = vi.fn();
    const onCancelCage = vi.fn();
    render(
      <SudokuCreateInputBar
        size={6}
        createTool="cage"
        draftCageCells={[0, 1]}
        onInputGiven={vi.fn()}
        onClearSelectedGiven={vi.fn()}
        onSaveCage={onSaveCage}
        onCancelCage={onCancelCage}
      />,
    );

    const sumInput = screen.getByPlaceholderText("Sum (optional)");
    // Max sum for 6x6 is 21; out-of-range values must not submit.
    fireEvent.change(sumInput, { target: { value: "30" } });
    fireEvent.keyDown(sumInput, { key: "Enter" });
    expect(onSaveCage).not.toHaveBeenCalled();

    fireEvent.change(sumInput, { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Cage" }));
    expect(onSaveCage).toHaveBeenCalledWith(11);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancelCage).toHaveBeenCalledTimes(1);
  });
});
