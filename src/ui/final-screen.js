// 最終章の遊ぶ画面（要件6.4。試作 docs/prototypes/final-chapter.html と同じ流れ。2026-11-15 発案者と決定）。
// 門：門の響きを聞く → 手持ちの辺をタップで聞き比べ（与えられた2辺と重ねて鳴らせるのはフリー・選択プレイだけ）→ 1本を差し出す。
// 扉：同じ長さの扉用2本を選んで「直角に開く」。直角三角形が開き、各辺に正方形を描いて面積の関係（36＋36＝72）を見せる。
// 画面は章末の謎と同じ枠組み（上に絵、下に辺とボタン）。辺はコードで描く木の棒
import { svg } from './svg.js';
import { woodDefs, woodBar, part, PIN } from './instrument-parts.js';
import { storyArt } from '../content/story.js';
import { GATES, FINAL_K, gateSound } from '../content/final.js';
import { TIMBRES } from '../content/timbres.js';
import { resultDelayMs } from './timing.js';
import { drawClosed } from './triangle-view.js';
import { colorOf } from '../core/color.js';
import { len } from '../core/length.js';

// 2026-11-27：門ごとにそばの弦が加わり行が増えたので、1行を少し詰める（40 → 36）
const W = 320, ROW = 36, TOP = 8;
const hz = n => FINAL_K / n;
const GATE_BG = ['temple-three-gates-000', 'temple-three-gates-100', 'temple-three-gates-110', 'temple-three-gates-111'];

export function createFinalScreen({ audio }) {
  const $ = id => document.getElementById(id);
  const picture = $('final-picture'), bars = $('final-bars'), guide = $('final-guide');
  const listen = $('final-listen'), mine = $('final-mine'), offer = $('final-offer'), open = $('final-open'), next = $('final-next');
  let P = null, opts = null, chosen = [], mode = 'free', after = null, busy = false, waitTimer = 0;
  // 差し出した和音を鳴らし終えてから次の場面へ移るまでの待ち（和音 1.6秒＋判定のあとの待ち（設定）。2026-11-15 発案者「音がブツっと切れる」）
  const offerRingMs = () => 1600 + resultDelayMs();

  const canHearMine = () => mode === 'free' || mode === 'select';
  function picture1(art) {
    const img = document.createElement('img');
    img.src = storyArt(art); img.alt = ''; img.className = 'story-layer'; img.style.left = '0'; img.style.top = '0'; img.style.width = '100%';
    picture.replaceChildren(img);
  }
  // 辺の並び：rows = [{ n, label, given, door, key }]。given は門の辺（選べない）。key は選ぶときの印（門では弦の id、扉では手持ちの番号）
  function drawRows(rows) {
    while (bars.firstChild) bars.firstChild.remove();
    woodDefs(bars);
    const max = 24;
    rows.forEach((r, k) => {
      const y = TOP + 18 + k * ROW, w = Math.max(30, (r.n / max) * 210);
      const p = [16, y], q = [16 + w, y], sp = [p[0] + 8, y - 8], sq = [q[0] - 8, y - 8];
      const g = svg('g', { class: `riddle-row${r.given ? ' given' : ''}${r.door ? ' door' : ''}`, 'data-k': r.key ?? '' });
      g.append(svg('rect', { x: 4, y: y - ROW / 2 + 1, width: W - 8, height: ROW - 4, rx: 8, class: 'riddle-sel' }));
      g.append(woodBar(p, q, bars));
      g.append(svg('line', { x1: sp[0], y1: sp[1], x2: sq[0], y2: sq[1], class: 'riddle-string' }));
      g.append(part('string-pin', sp, PIN * 2, '#caa25a'), part('string-pin', sq, PIN * 2, '#caa25a'));
      g.append(svg('text', { x: q[0] + 10, y: y + 5, class: 'tri-label riddle-label' }, `${r.n}`));
      g.append(svg('text', { x: W - 10, y: y + 5, 'text-anchor': 'end', class: 'final-tag' }, r.label));
      if (!r.given) g.append(svg('rect', { x: 0, y: y - ROW / 2, width: W, height: ROW, class: 'riddle-hit', fill: 'transparent' }));
      bars.append(g);
    });
    bars.setAttribute('viewBox', `0 0 ${W} ${TOP + 18 + rows.length * ROW - 10}`);
  }
  function mark() { for (const row of bars.querySelectorAll('.riddle-row')) row.classList.toggle('chosen', chosen.includes(row.dataset.k)); }
  // 選んでいる弦（門では choices の中から id で探す）
  const choiceOf = key => P.choices().find(c => c.id === key) ?? null;
  // 失敗の残り（ノーマル・エキスパート）を案内の最後に添える
  const livesNote = () => { const n = opts?.lives?.(); return Number.isFinite(n) ? `（失敗の残り ${n} 回）` : ''; };
  // 鎧の門：光の三角形（光の弦 10 と門の辺）をうっすら見せる（第3章の影の面と同じ考え。2026-11-27 発案者）
  function drawLightGhost(g) {
    const box = svg('svg', { class: 'final-ghost', viewBox: '0 0 320 210', 'aria-hidden': 'true' });
    const ns = [...g.given, g.light];
    drawClosed(box, ns.map((n, k) => ({ length: len(n), color: colorOf(hz(n)), k })));
    const fill = box.querySelector('#tri-fill'); // 遊ぶ画面の三角形と同じ名前にしない（色は光から影への三角形と同じ）
    fill?.removeAttribute('id'); fill?.setAttribute('class', 'mirror-tri-fill');
    picture.append(box);
  }

  // ---------- 門 ----------
  function showGate() {
    const g = P.current;
    chosen = [];
    picture1(GATE_BG[P.opened.length]);
    if (g.light) drawLightGhost(g);
    // 門ごとの案内（2026-11-27 発案者：門ごとに前の章をたどり、段を上げる）
    const lead = g.light ? 'この門が鳴らすのは光の響き。でも、開くのは響きの影でだけ。'
      : g.buildUp ? '門の2本は、同じファの1オクターブ違い。あと1本で、澄んだ比の響きに。'
      : '門の響きと同じ和音になる弦を。';
    guide.textContent = `${g.name}の門：${lead}手持ちと門のそばの弦から1本差し出そう。差し出した弦はなくなります。${livesNote()}`;
    showGateRows();
    listen.hidden = false; listen.disabled = false; mine.hidden = !canHearMine(); offer.hidden = false; open.hidden = true; next.hidden = true;
    render();
  }
  function render() {
    mark();
    if (P.atDoor) { open.disabled = chosen.length !== 2; return; }
    const c = chosen.length === 1 ? choiceOf(chosen[0]) : null;
    const ok = !!c && !c.door;
    offer.disabled = !ok || busy; mine.disabled = !ok || busy;
  }

  // ---------- 扉 ----------
  function showDoor() {
    chosen = [];
    picture1('temple-final-door-closed');
    guide.textContent = '最後の扉：巻物の言葉「ひとしき二本を、直角に開け」。同じ長さの2本を選んで、直角に開こう。';
    drawRows(P.hand.map((h, k) => ({ n: h.n, label: h.door ? '扉用' : '', door: h.door, key: String(k) })));
    listen.hidden = true; mine.hidden = true; offer.hidden = true; open.hidden = false; next.hidden = true;
    render();
  }
  // 直角に開いた三角形と、各辺の正方形（F-011）
  function drawRight(n) {
    while (bars.firstChild) bars.firstChild.remove();
    const s = 9, ox = 120, oy = 150; // 1単位の長さ、直角の頂点
    const A = [ox, oy], B = [ox + n * s, oy], C = [ox, oy - n * s];
    const sq = (p, q, cls, label) => {
      const dx = q[0] - p[0], dy = q[1] - p[1];
      const r = [q[0] - dy, q[1] + dx], t = [p[0] - dy, p[1] + dx];
      bars.append(svg('polygon', { points: `${p} ${q} ${r} ${t}`, class: cls }));
      bars.append(svg('text', { x: (p[0] + r[0]) / 2, y: (p[1] + r[1]) / 2 + 5, 'text-anchor': 'middle', class: 'final-area' }, label));
    };
    // 正方形は三角形の外側へ（p→q の右手側に作る）
    sq(A, B, 'final-sq', `${n * n}`); // 下の辺
    sq(C, A, 'final-sq', `${n * n}`); // 左の辺
    sq(B, C, 'final-sq hyp', `${2 * n * n}`); // 斜辺
    bars.append(svg('polygon', { points: `${A} ${B} ${C}`, class: 'final-tri' }));
    bars.append(svg('text', { x: 160, y: 18, 'text-anchor': 'middle', class: 'final-area' }, `${n * n} ＋ ${n * n} ＝ ${2 * n * n}　斜辺は ${n}√2`));
    bars.setAttribute('viewBox', '0 0 320 260');
  }

  // 揺れ終わったら「揺れ」の印を外す（付けたままだと、画面を出し直したときにもう一度揺れる。遊ぶ画面と同じ直し方）
  picture.addEventListener('animationend', () => picture.classList.remove('shake', 'flicker'));
  bars.addEventListener('pointerdown', e => {
    const row = e.target.closest('.riddle-row');
    if (!row || !P || busy || row.classList.contains('given')) return;
    const k = row.dataset.k;
    if (!k) return;
    if (P.atDoor) chosen = chosen.includes(k) ? chosen.filter(x => x !== k) : [...chosen, k].slice(-2);
    else chosen = [k];
    const n = P.atDoor ? P.hand[Number(k)]?.n : choiceOf(k)?.n;
    if (n) audio.pluckGut(hz(n), { sustain: 'cut' });
    render();
  });
  // 門の響き。盾の門は、門の2本を先に鳴らしてから3音（足りない1本を聞かせる）。鎧の門は光の響き
  listen.addEventListener('click', () => {
    const g = P.current;
    audio.stopAll();
    if (g.buildUp) {
      audio.chord(g.given.map(hz), { timbre: TIMBRES.epiano, duration: 1.1 });
      audio.chord(gateSound(g).map(hz), { timbre: TIMBRES.epiano, delay: 1.3, duration: 2 });
    } else audio.chord(gateSound(g).map(hz), { timbre: TIMBRES.epiano, duration: 2 });
  });
  mine.addEventListener('click', () => {
    const c = chosen.length === 1 ? choiceOf(chosen[0]) : null;
    if (!c) return;
    audio.stopAll(); audio.chord([...P.current.given, c.n].map(hz), { timbre: TIMBRES.epiano, duration: 2 });
  });
  offer.addEventListener('click', () => {
    if (chosen.length !== 1 || busy) return;
    audio.stopAll();
    const g = P.current, r = P.offerChoice(chosen[0]);
    audio.chord([...g.given, r.used.n].map(hz), { timbre: TIMBRES.epiano, duration: 1.6 });
    // 門が開く・ZAP のときは、和音を鳴らし終えてから紙芝居へ移る（紙芝居は始めに音を止めるため、すぐ移ると音が切れていた）
    const then = r.result === 'open' ? () => opts?.onGateOpen(r) : r.zap.length ? () => opts?.onZap(r.zap) : null;
    if (then) {
      busy = true; listen.disabled = mine.disabled = offer.disabled = true;
      guide.textContent = r.result === 'open' ? '門が、響きに応えています……' : '門の響きが、乱れています……';
      waitTimer = setTimeout(() => { busy = false; then(); }, offerRingMs());
      return;
    }
    // 間違えたとき：ノーマル・エキスパートは失敗の残りを1つ使う（流れの側。2026-11-27 発案者）。使い切ったら流れの側がゲームオーバーを出す
    if (opts?.onWrong?.(r) === 'over') return;
    if (r.light) {
      // 鎧の門で光の弦：光の和音が鳴り、門は一瞬光るが開かない（揺らさない。ここが捻り）
      guide.textContent = `門が一瞬、光りました。でも、開きません。光の響きでは、この門は開かないようです。長さ ${r.used.n} の弦は、門に残りました。${livesNote()}`;
      picture.classList.remove('flicker'); void picture.offsetWidth; picture.classList.add('flicker');
    } else {
      guide.textContent = `門は応えません。長さ ${r.used.n} の弦は、門に残りました。もう一度、門の響きを聞いてみよう。${livesNote()}`;
      picture.classList.remove('shake'); void picture.offsetWidth; picture.classList.add('shake'); // 揺れ終わったら外す（下の animationend）
    }
    showGateRows();
  });
  // 門の辺2本と、選べる弦（並びは門ごとに混ぜる。札は出さない。扉用は門では選べないので出さない）
  function showGateRows() {
    const g = P.current; chosen = [];
    drawRows([...g.given.map(n => ({ n, label: '門の辺', given: true })), ...P.choices().filter(c => !c.door).map(c => ({ n: c.n, label: '', key: c.id }))]);
    render();
  }
  open.addEventListener('click', () => {
    if (chosen.length !== 2) return;
    const [i, j] = chosen.map(Number), n = P.hand[i].n;
    audio.stopAll();
    if (!P.openDoor(i, j)) {
      guide.textContent = '扉は動きません。同じ長さの2本を選ぼう（巻物「ひとしき二本を」）。';
      audio.chord([P.hand[i].n, P.hand[j].n].map(hz), { timbre: TIMBRES.epiano, duration: 1 });
      return;
    }
    drawRight(n);
    guide.textContent = `直角に開くと、2つの辺の正方形を合わせた広さが、新しい辺の正方形と同じになりました（${n * n}＋${n * n}＝${2 * n * n}）。整数では書けない長さ、${n}√2 が生まれました。`;
    audio.chord([hz(n), hz(n), hz(n * Math.SQRT2)], { timbre: TIMBRES.epiano, duration: 2.6, strum: 0.08 });
    open.hidden = true; next.hidden = false;
    after = opts.onDoor;
  });
  next.addEventListener('click', () => { const cb = after; after = null; cb?.(); });
  $('final-title').addEventListener('click', () => { const cb = opts?.onTitle; stop(); cb?.(); });

  // play：FinalPlay。modeId：遊び方（自分の和音を鳴らせるのはフリー・選択プレイだけ）
  // onWrong(結果)：間違えたとき（'over' を返したらゲームオーバー）。lives()：失敗の残り（数えない遊び方は null）
  function start(play, { modeId, onGateOpen, onZap, onDoor, onTitle, onWrong = null, lives = null }) {
    P = play; mode = modeId; opts = { onGateOpen, onZap, onDoor, onTitle, onWrong, lives };
    $('final-place').textContent = '最終章　神殿の奥';
    if (P.atDoor) showDoor(); else showGate();
  }
  function stop() { clearTimeout(waitTimer); busy = false; audio.stopAll(); opts = null; }
  return { start, stop };
}
