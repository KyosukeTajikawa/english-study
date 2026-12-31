import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Home from "@/app/page";

const pathname = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

const { AppNav } = await import("../AppNav");

describe("AppNav", () => {
  it.each([
    ["/", "ホーム"],
    ["/vocabulary", "単語帳"],
    ["/vocabulary/edit", "単語帳"],
    ["/history", "履歴"],
  ])("marks the current section on %s", (path, label) => {
    // Arrange
    pathname.current = path;

    // Act
    render(<AppNav />);

    // Assert
    expect(screen.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    expect(screen.getAllByRole("link").filter((link) => link.hasAttribute("aria-current"))).toHaveLength(1);
  });
});

describe("Home", () => {
  it("links to registration and the vocabulary list", () => {
    render(<Home />);

    expect(screen.getByRole("link", { name: "単語を登録する" })).toHaveAttribute("href", "/vocabulary/new");
    expect(screen.getByRole("link", { name: "単語帳を見る" })).toHaveAttribute("href", "/vocabulary");
  });
});
