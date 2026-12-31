import { describe, expect, it } from "vitest";
import { shuffleChoices } from "../shuffle";

/** 決まった順に値を返す乱数。 */
function sequence(...values: number[]): () => number {
  let index = 0;
  return () => values[index++ % values.length] ?? 0;
}

describe("shuffleChoices", () => {
  it("returns the same values in a new array without changing the input", () => {
    // Arrange
    const choices = ["a", "b", "c", "d"];

    // Act
    const shuffled = shuffleChoices(choices, Math.random);

    // Assert
    expect([...shuffled].sort()).toEqual(["a", "b", "c", "d"]);
    expect(shuffled).not.toBe(choices);
    expect(choices).toEqual(["a", "b", "c", "d"]);
  });

  it("follows the random source (Fisher–Yates)", () => {
    // 0 を返し続けると、各ステップで先頭と入れ替わる
    expect(shuffleChoices(["a", "b", "c", "d"], sequence(0))).toEqual(["b", "c", "d", "a"]);
  });

  it("keeps the order when the random source always picks the last position", () => {
    expect(shuffleChoices(["a", "b", "c", "d"], sequence(0.999))).toEqual(["a", "b", "c", "d"]);
  });

  it("handles an empty list", () => {
    expect(shuffleChoices([], Math.random)).toEqual([]);
  });
});
