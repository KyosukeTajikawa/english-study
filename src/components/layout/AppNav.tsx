"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * 画面間のナビゲーション。
 * ★ 以降のステップで画面（/review、/history、/settings）が増えるたびにここへ追加する。
 *   ステップ10の通し E2E（登録 → 復習 → 履歴）はこのリンクを辿る。
 */
const NAV_ITEMS = [
  { href: "/", label: "ホーム" },
  { href: "/vocabulary", label: "単語帳" },
  { href: "/history", label: "履歴" },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppNav() {
  const pathname = usePathname() ?? "/";

  return (
    <nav aria-label="メイン" className="border-b border-zinc-200 dark:border-zinc-800">
      <ul className="mx-auto flex max-w-3xl gap-1 px-4">
        {NAV_ITEMS.map(({ href, label }) => {
          const isCurrent = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                className={`block px-3 py-3 text-sm ${
                  isCurrent
                    ? "border-b-2 border-zinc-900 font-semibold dark:border-zinc-100"
                    : "text-zinc-600 dark:text-zinc-400"
                }`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
