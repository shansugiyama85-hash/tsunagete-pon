// スコアの保存と、ランキングの読み込み。
// Supabase のキーがあれば Supabase の puzzle_scores テーブルを使い、
// なければ（まだ設定していないときは）ブラウザの中だけに保存します。
import { createClient } from '@supabase/supabase-js';

const TABLE = 'puzzle_scores';
// Supabase と Vercel の連携（NEXT_PUBLIC_〜）で入った値を優先し、
// なければ手で入れた値（VITE_〜）を使う
const env = import.meta.env;
const url = env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL;
const key =
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabase = url && key ? createClient(url, key) : null;
export const isOnline = Boolean(supabase);

const LOCAL_KEY = 'tsunagete-pon-scores';

function readLocal() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY)) || [];
  } catch {
    return [];
  }
}

/** スコアを1行保存する。保存できた行を返す */
export async function saveScore(name, score) {
  if (supabase) {
    const { data, error } = await supabase
      .from(TABLE)
      .insert({ name, score })
      .select('id, name, score, created_at')
      .single();
    if (error) throw error;
    return data;
  }
  const row = { id: Date.now(), name, score, created_at: new Date().toISOString() };
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify([...readLocal(), row]));
  } catch {
    /* 保存できない環境でもゲームは続ける */
  }
  return row;
}

/** 上位10人を取る */
export async function fetchTop10() {
  if (supabase) {
    const { data, error } = await supabase
      .from(TABLE)
      .select('id, name, score, created_at')
      .order('score', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(10);
    if (error) throw error;
    return data;
  }
  return readLocal()
    .sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at))
    .slice(0, 10);
}
