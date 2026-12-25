import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProgressIndicator } from "../ProgressIndicator";

describe("ProgressIndicator", () => {
  it("shows the count and exposes it as a progress bar", () => {
    // Act
    render(<ProgressIndicator answered={3} total={10} />);

    // Assert
    expect(screen.getByText("3 / 10 問")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "進捗" });
    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar).toHaveAttribute("aria-valuemax", "10");
  });

  it("clamps the value into range", () => {
    render(<ProgressIndicator answered={12} total={10} />);

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "10");
  });

  it("does not divide by zero when there are no questions", () => {
    render(<ProgressIndicator answered={0} total={0} />);

    expect(screen.getByText("0 / 0 問")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });
});
