import './style.css';
import { saveScore, fetchTop10, isOnline } from './scores.js';

const COLS = 7;
const ROWS = 7;
const GAME_SECONDS = 60;
// 色だけでなく形でも見分けられるようにする
const KINDS = [
  { name: 'red', mark: '●' },
  { name: 'blue', mark: '▲' },
  { name: 'green', mark: '■' },
  { name: 'yellow', mark: '◆' },
  { name: 'purple', mark: '★' },
];

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const wrapEl = $('board-wrap');
const lineEl = $('path-line');
const fxEl = $('fx');
const nameInput = $('name');

let grid = []; // grid[r][c] = { kind, id, fresh }
let nextId = 1;
let path = []; // [{ r, c }]
let state = null;

// ---------- 画面切り替え・ランキング ----------
function show(screen) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(`screen-${screen}`).classList.add('active');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

async function renderRanking(listEl, highlightId = null) {
  listEl.innerHTML = '<li class="empty">読み込み中…</li>';
  try {
    const rows = await fetchTop10();
    if (!rows.length) {
      listEl.innerHTML = '<li class="empty">まだ記録がありません。1番乗りしよう！</li>';
      return;
    }
    listEl.innerHTML = rows
      .map(
        (r, i) =>
          `<li class="${r.id === highlightId ? 'me' : ''}"><span class="rank">${i + 1}</span><span class="rname">${escapeHtml(r.name)}</span><span class="rscore">${r.score}</span></li>`,
      )
      .join('');
  } catch (e) {
    console.error(e);
    listEl.innerHTML = '<li class="empty">ランキングを読み込めませんでした</li>';
  }
}

// ---------- 盤面 ----------
const randomTile = () => ({ kind: Math.floor(Math.random() * KINDS.length), id: nextId++, fresh: true });

function newGrid() {
  grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, randomTile));
  if (!hasMove()) newGrid();
}

/** 3つ以上つながる同じタイルのかたまりがあるか（ななめ含む） */
function hasMove() {
  const seen = new Set();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (seen.has(r * COLS + c)) continue;
      const kind = grid[r][c].kind;
      const stack = [[r, c]];
      seen.add(r * COLS + c);
      let size = 0;
      while (stack.length) {
        const [y, x] = stack.pop();
        size++;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const ny = y + dy;
            const nx = x + dx;
            if (ny < 0 || nx < 0 || ny >= ROWS || nx >= COLS) continue;
            const k = ny * COLS + nx;
            if (seen.has(k) || grid[ny][nx].kind !== kind) continue;
            seen.add(k);
            stack.push([ny, nx]);
          }
        }
      }
      if (size >= 3) return true;
    }
  }
  return false;
}

function renderBoard() {
  boardEl.innerHTML = '';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = grid[r][c];
      const el = document.createElement('div');
      el.className = `cell k-${KINDS[t.kind].name}${t.fresh ? ' fresh' : ''}`;
      el.dataset.r = r;
      el.dataset.c = c;
      el.textContent = KINDS[t.kind].mark;
      boardEl.appendChild(el);
      t.fresh = false;
    }
  }
  updatePathView();
}

const cellEl = (r, c) => boardEl.children[r * COLS + c];

function updatePathView() {
  boardEl.querySelectorAll('.sel').forEach((e) => e.classList.remove('sel'));
  path.forEach(({ r, c }) => cellEl(r, c).classList.add('sel'));
  lineEl.setAttribute('points', path.map(({ r, c }) => `${c + 0.5},${r + 0.5}`).join(' '));
  lineEl.dataset.kind = path.length ? KINDS[grid[path[0].r][path[0].c].kind].name : '';
  lineEl.classList.toggle('ok', path.length >= 3);
  $('hud-chain').textContent = path.length;
}

// ---------- なぞる操作 ----------
/** 指の位置にあるマス（マスの中心付近にあるときだけ） */
function cellAt(ev) {
  const rect = boardEl.getBoundingClientRect();
  const cw = rect.width / COLS;
  const ch = rect.height / ROWS;
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  const c = Math.floor(x / cw);
  const r = Math.floor(y / ch);
  if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return null;
  // ななめに動かしたとき、となりのマスを拾いすぎないよう中心付近だけ反応
  const dx = x - (c + 0.5) * cw;
  const dy = y - (r + 0.5) * ch;
  if (Math.hypot(dx, dy) > cw * 0.42) return null;
  return { r, c };
}

function onDown(ev) {
  if (!state?.running || state.busy) return;
  const cell = cellAt(ev);
  if (!cell) return;
  try {
    boardEl.setPointerCapture(ev.pointerId);
  } catch {
    /* 指を追いかけられなくても、なぞる操作は続ける */
  }
  path = [cell];
  updatePathView();
}

function onMove(ev) {
  if (!path.length) return;
  const cell = cellAt(ev);
  if (!cell) return;
  const last = path[path.length - 1];
  if (cell.r === last.r && cell.c === last.c) return;
  // ひとつ前に戻ったら取り消し
  const prev = path[path.length - 2];
  if (prev && prev.r === cell.r && prev.c === cell.c) {
    path.pop();
    updatePathView();
    return;
  }
  const adjacent = Math.max(Math.abs(cell.r - last.r), Math.abs(cell.c - last.c)) === 1;
  const sameKind = grid[cell.r][cell.c].kind === grid[last.r][last.c].kind;
  const used = path.some((p) => p.r === cell.r && p.c === cell.c);
  if (adjacent && sameKind && !used) {
    path.push(cell);
    updatePathView();
  }
}

function onUp() {
  if (!path.length) return;
  const chain = path;
  path = [];
  if (chain.length >= 3 && state?.running) clearChain(chain);
  else updatePathView();
}

function pointsFor(n) {
  return n * 10 + (n - 3) * n * 5;
}

function popText(r, c, text, cls = '') {
  const el = document.createElement('div');
  el.className = `float ${cls}`;
  el.textContent = text;
  el.style.left = `${((c + 0.5) / COLS) * 100}%`;
  el.style.top = `${((r + 0.5) / ROWS) * 100}%`;
  fxEl.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

function clearChain(chain) {
  state.busy = true;
  const n = chain.length;
  const gained = pointsFor(n);
  state.score += gained;
  state.clears++;
  state.maxChain = Math.max(state.maxChain, n);
  const bonus = n >= 9 ? 5 : n >= 6 ? 2 : 0;
  state.endAt += bonus * 1000;

  const last = chain[n - 1];
  popText(last.r, last.c, `+${gained}`);
  if (bonus) popText(Math.max(0, last.r - 1), last.c, `+${bonus}秒`, 'time');
  chain.forEach(({ r, c }) => cellEl(r, c).classList.add('pop'));
  $('hud-score').textContent = state.score;
  updatePathView();

  setTimeout(() => {
    // 消えたところに上のタイルを落とし、上から新しいタイルを足す
    const gone = new Set(chain.map(({ r, c }) => r * COLS + c));
    for (let c = 0; c < COLS; c++) {
      const keep = [];
      for (let r = ROWS - 1; r >= 0; r--) if (!gone.has(r * COLS + c)) keep.push(grid[r][c]);
      for (let r = ROWS - 1, i = 0; r >= 0; r--, i++) grid[r][c] = keep[i] ?? randomTile();
    }
    if (!hasMove()) {
      newGrid();
      $('hint').textContent = 'つなげる場所がないので、シャッフル！';
    } else {
      $('hint').textContent = '同じタイルを3つ以上なぞってね';
    }
    renderBoard();
    state.busy = false;
  }, 220);
}

boardEl.addEventListener('pointerdown', onDown);
boardEl.addEventListener('pointermove', onMove);
boardEl.addEventListener('pointerup', onUp);
boardEl.addEventListener('pointercancel', onUp);

// ---------- ゲームの流れ ----------
function tick() {
  if (!state.running) return;
  const left = Math.max(0, state.endAt - performance.now()) / 1000;
  $('hud-time').textContent = Math.ceil(left);
  $('timebar-fill').style.width = `${Math.min(100, (left / GAME_SECONDS) * 100)}%`;
  $('timebar-fill').classList.toggle('low', left < 10);
  if (left <= 0) {
    endGame();
    return;
  }
  state.raf = requestAnimationFrame(tick);
}

function startGame() {
  const name = nameInput.value.trim();
  if (!name) {
    nameInput.focus();
    nameInput.classList.add('error');
    return;
  }
  nameInput.classList.remove('error');
  try {
    localStorage.setItem('tsunagete-pon-name', name);
  } catch {}

  state = { name, score: 0, clears: 0, maxChain: 0, running: true, busy: false, endAt: performance.now() + GAME_SECONDS * 1000 };
  path = [];
  $('hud-score').textContent = '0';
  $('hint').textContent = '同じタイルを3つ以上なぞってね';
  show('play');
  newGrid();
  renderBoard();
  tick();
}

async function endGame() {
  state.running = false;
  path = [];
  cancelAnimationFrame(state.raf);

  $('result-name').textContent = `${state.name} さん`;
  $('result-score').textContent = state.score;
  $('result-detail').textContent = `消した回数 ${state.clears} ／ いちばん長いつなぎ ${state.maxChain}個`;
  show('result');

  const status = $('save-status');
  status.className = 'save-status';
  status.textContent = '記録を保存中…';
  let savedId = null;
  try {
    const row = await saveScore(state.name, state.score);
    savedId = row.id;
    status.textContent = isOnline ? '記録をSupabaseに保存しました' : '記録をこのブラウザに保存しました（Supabase未接続）';
    status.classList.add('ok');
  } catch (e) {
    console.error(e);
    status.textContent = '記録を保存できませんでした（URL・キー・RLSのルールを確認してください）';
    status.classList.add('ng');
  }
  renderRanking($('ranking-result'), savedId);
}

// ---------- 初期化 ----------
try {
  nameInput.value = localStorage.getItem('tsunagete-pon-name') || '';
} catch {}
$('path-layer').setAttribute('viewBox', `0 0 ${COLS} ${ROWS}`);
$('mode-label').textContent = isOnline ? 'みんなの記録（Supabase）' : 'このブラウザの記録（Supabase未接続）';
$('btn-start').addEventListener('click', startGame);
nameInput.addEventListener('keydown', (e) => e.key === 'Enter' && startGame());
$('btn-retry').addEventListener('click', startGame);
$('btn-home').addEventListener('click', () => {
  show('title');
  renderRanking($('ranking-title'));
});
renderRanking($('ranking-title'));

// テスト用（ブラウザのコンソールから盤面を見る）
window.__puzzle = { get grid() { return grid; }, COLS, ROWS };
