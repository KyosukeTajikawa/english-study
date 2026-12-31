/**
 * 選択肢の表示順をランダムにする（Fisher–Yates）。元の配列は変えず、新しい配列を返す。
 *
 * Gemini は正解を先頭に置きがちなので、そのまま出すと位置で答えが分かってしまう。
 * 並びを変えても解答は値で送るので、判定には影響しない（doc/steps/07-study-screen.md の 4）。
 */
export function shuffleChoices(choices: readonly string[], random: () => number): string[] {
  const shuffled = [...choices];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    const current = shuffled[index] as string;
    shuffled[index] = shuffled[target] as string;
    shuffled[target] = current;
  }
  return shuffled;
}
