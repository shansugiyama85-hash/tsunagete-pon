import { defineConfig } from 'vite';

// Supabase と Vercel の連携は NEXT_PUBLIC_ で始まる名前で URL と公開用キーを入れるので、
// それもゲームの画面から読めるようにする（NEXT_PUBLIC_ 以外の秘密のキーは読まない）
export default defineConfig({
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
});
