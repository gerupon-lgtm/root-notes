// 最終章の進み方（要件6.4）。画面・音に触れない。
// 手持ち：章末の謎で持ち帰った武具（選んだ長さ）＋おとりの辺。門で1本使うとなくなる（使った武具は門の先の小部屋に残る）。
// 正しければ門が開き報酬をもらう（辺6は「扉用」で門には使えない）。間違えた辺もなくなる。
// 門ごとに、そのそばに置かれた弦（わな。GATES の loose）も選べる。差し出すとなくなる（2026-11-27 発案者）。
// 間違えたときの失敗の数え方は流れの側（ノーマル・エキスパートで1つ使う）。
// この先の門が解けなくなったら ZAP：足りない武具の謎へだけ戻り、解き直したら最終章を初めから（要件6.4）
import { GATES, DOOR_EDGE } from '../content/final.js';
import { len, closes } from '../core/length.js';

// 手持ちの辺 { id, n, tag, door }。tag は武具の名前（画面には出さない。2026-11-27 発案者：札で答えが分かってしまうため）、
// door は扉用（門に使えない）。id は並べ替えても同じ弦を指すための番号
let nextId = 1;
const handItem = (n, tag, door = false, art = null) => ({ id: `h${nextId++}`, n, tag, art, door });
export function startHand(artifacts, decoys = []) {
  const hand = [];
  for (const g of GATES) if (Number.isInteger(artifacts?.[g.art])) hand.push(handItem(artifacts[g.art], g.name, false, g.art));
  for (const n of decoys) hand.push(handItem(n, '拾った弦'));
  return hand;
}

// 門 from から先を解くのに、手持ちに足りない武具（門ごとに1本使う）。足りていれば []
export function missingFrom(from, hand) {
  const rest = hand.filter(h => !h.door).map(h => h.n), miss = [];
  for (let i = from; i < GATES.length; i++) {
    const k = rest.indexOf(GATES[i].answer);
    if (k < 0) miss.push(GATES[i].art); else rest.splice(k, 1);
  }
  return miss;
}

// 並びを混ぜる（random は 0〜1 を返す関数）
function shuffled(xs, random) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export class FinalPlay {
  // random：門ごとの並びを混ぜる乱数（テストでは決まった値を渡す）
  constructor({ artifacts, decoys = [], random = Math.random }) {
    this.hand = startHand(artifacts, decoys);
    this.random = random;
    this.gate = 0; // 今の門（GATES の番号）。3なら扉
    this.scroll = false;
    this.opened = []; // 開いた門の番号
    this.doorOpen = false;
    this.lastAnswerAt = -1; // 前の門で正解が並んでいた位置
    this.#arrange();
  }
  get atDoor() { return this.gate >= GATES.length; }
  get current() { return GATES[this.gate] ?? null; }
  // 最終章に入った時点で足りない武具（あれば ZAP）
  missing() { return missingFrom(this.gate, this.hand); }
  // 門で使える手持ち（扉用は使えない）
  usable() { return this.hand.map((h, i) => ({ ...h, i })).filter(h => !h.door); }

  // 門ごとに、そのそばの弦を置き、選べる弦の並びを決める。
  // 並びは毎回混ぜ、正解が前の門と同じ位置に来ないようにする（2026-11-27 発案者「毎回同じ傾向でクリアできるのは避けたい」）
  #arrange() {
    const g = this.current;
    this.loose = g ? (g.loose ?? []).map((n, k) => ({ id: `g${this.gate}-${k}`, n, tag: '門の弦', door: false, loose: true })) : [];
    const ids = [...this.hand.filter(h => !h.door), ...this.loose].map(x => x.id);
    let order = shuffled(ids, this.random);
    const answerAt = o => o.findIndex(id => this.#find(id)?.n === g?.answer);
    for (let tries = 0; g && tries < 20 && answerAt(order) === this.lastAnswerAt; tries++) order = shuffled(ids, this.random);
    this.order = order;
    if (g) this.lastAnswerAt = answerAt(order);
  }
  #find(id) { return this.hand.find(h => h.id === id) ?? this.loose.find(x => x.id === id) ?? null; }

  // 門で選べる弦（並べる順）。扉用は門に使えないので最後に置く（選べない）
  choices() {
    const live = this.order.map(id => this.#find(id)).filter(Boolean);
    return [...live, ...this.hand.filter(h => h.door)];
  }

  // 弦を差し出す（id で指す）。{ result: 'open'|'wrong', gate, used, light, zap: [足りない武具] }
  offerChoice(id) {
    const g = this.current;
    if (!g) throw new Error('もう門はありません。');
    const h = this.#find(id);
    if (!h || h.door) throw new Error('その辺は門に使えません。');
    if (h.loose) this.loose = this.loose.filter(x => x.id !== id);
    else this.hand = this.hand.filter(x => x.id !== id);
    if (!h.loose && h.n === g.answer) {
      this.opened.push(this.gate);
      if (g.reward === 'scroll') this.scroll = true;
      else this.hand.push(handItem(g.reward, '扉用', true));
      this.gate++;
      this.#arrange();
      return { result: 'open', gate: g, used: h, light: false, zap: [] };
    }
    return { result: 'wrong', gate: g, used: h, light: !!g.light && h.n === g.light, zap: missingFrom(this.gate, this.hand) };
  }
  // 手持ちの i 番目を差し出す（前の形。テストと確認用）
  offer(i) {
    const h = this.hand[i];
    if (!h) throw new Error('その辺はありません。');
    return this.offerChoice(h.id);
  }

  // 扉：手持ちの i・j を直角に開く。同じ長さの扉用2本なら開く
  openDoor(i, j) {
    if (!this.atDoor) throw new Error('まだ扉ではありません。');
    const a = this.hand[i], b = this.hand[j];
    const ok = i !== j && a && b && a.n === b.n && a.n === DOOR_EDGE;
    if (ok) this.doorOpen = true;
    return ok;
  }
}

// 機械検査（C-03。2026-11-15 合意、2026-11-27 改訂）：各門で、正しい武具を使えば三角形が閉じ、
// その門で選べる弦（手持ち＋そばの弦）のうち、開くのはちょうど1本
export function checkGates(hand) {
  return GATES.map((g, k) => {
    const usable = hand.filter(h => !h.door);
    const answers = usable.filter(h => h.n === g.answer).length;
    const looseAnswers = (g.loose ?? []).filter(n => n === g.answer).length;
    return { gate: k, closes: closes([...g.given, g.answer].map(n => len(n))), answers, looseAnswers };
  });
}
