# つなげてポン

60秒で、同じタイルをなぞってつなげて消すパズルゲームです。

- 同じ色・同じ形のタイルを、たて・よこ・ななめになぞってつなげる
- 3つ以上つないで指をはなすと消える。上のタイルが落ちてきて、上から新しいタイルが入る
- 点数：`つないだ数 × 10 ＋ (つないだ数 − 3) × つないだ数 × 5`（3個 30 ／ 5個 100 ／ 8個 280）
- 6個以上で +2秒、9個以上で +5秒
- なぞった道をひとつ戻ると、つなぎを取り消せる
- つなげる場所がなくなったら、自動でシャッフル
- 終わると、名前とスコアを Supabase の `puzzle_scores` テーブルに保存し、上位10人のランキングを表示

Supabase のキーをまだ入れていないときは、記録は「このブラウザの中だけ」に保存されます。

## 手元で動かす

```
npm install
npm run dev
```

## 1. Supabase（記録を残す倉庫）

1. Supabase の **SQL Editor** に [`supabase/setup.sql`](supabase/setup.sql) を貼って **Run**。
   - `puzzle_scores` テーブル・RLS・「読む／足す」ルールが一度に作られます。
   - ポップ・タップ・ラッシュと同じ Supabase プロジェクトで大丈夫です。
2. 緑の **Connect** ボタンから、**URL** と **PUBLISHABLE_KEY（公開用）** を確認。
3. `.env.example` をコピーして `.env.local` を作り、2つの値を入れる（GitHub には上がりません）。
   - **secret / service_role のキーは絶対に入れない。**

## 2. GitHub と 3. Vercel

ポップ・タップ・ラッシュと同じ流れです。新しいリポジトリに置き、Vercel で **Add New → Project** から読み込み、**Environment Variables** に次の2つを入れて Deploy。

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
