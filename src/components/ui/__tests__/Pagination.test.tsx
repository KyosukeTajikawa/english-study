import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "../Pagination";

function setup(offset: number, total: number) {
  const onPrevious = vi.fn();
  const onNext = vi.fn();
  const view = render(
    <Pagination offset={offset} total={total} pageSize={20} onPrevious={onPrevious} onNext={onNext} />,
  );
  return { onPrevious, onNext, view };
}

describe("Pagination", () => {
  it("renders nothing when everything fits on one page", () => {
    const { view } = setup(0, 20);

    expect(view.container).toBeEmptyDOMElement();
  });

  it("shows the range and moves between pages", async () => {
    // Arrange
    const { onPrevious, onNext } = setup(20, 45);
    const user = userEvent.setup();

    // Act
    await user.click(screen.getByRole("button", { name: "前へ" }));
    await user.click(screen.getByRole("button", { name: "次へ" }));

    // Assert
    expect(screen.getByText("21〜40 件 / 全 45 件")).toBeInTheDocument();
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("disables the buttons at the ends", () => {
    setup(40, 45);

    expect(screen.getByRole("button", { name: "次へ" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "前へ" })).toBeEnabled();
  });
});
