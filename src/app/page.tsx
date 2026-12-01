import Link from "next/link";

/** / — ホーム。各画面への入口。 */
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
      <h1 className="text-3xl font-bold">English Study</h1>
      <p className="mt-3 text-zinc-600 dark:text-zinc-400">
        出会った単語・イディオムを登録して、毎日の復習で定着させましょう。
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/vocabulary/new"
          className="rounded-md bg-zinc-900 px-5 py-3 text-center font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          単語を登録する
        </Link>
        <Link
          href="/vocabulary"
          className="rounded-md border border-zinc-300 px-5 py-3 text-center font-medium dark:border-zinc-700"
        >
          単語帳を見る
        </Link>
      </div>
    </main>
  );
}
