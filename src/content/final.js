// 最終章の中身（要件6.4・6.7・F-019。docs/design/段階5_最終章.md。2026-11-15 発案者と決めた8つ）。
// 3つの門（盾・剣・鎧の順）。各門で、与えられた2辺に手持ちから1本を足して、門の響きと同じ和音を作る。
// 正しければ門が開き、門の先の小部屋で武具が報酬を差し出す（盾・剣＝辺6「扉用」、鎧＝巻物）。
// 扉では、報酬の辺6を2本「直角に開く」と斜辺 6√2 が生まれ、封印の三角形 6・6・6√2 で扉が開く。
// 基準の音は謎・鐘と同じ（大きさ12の鐘＝ファ。src/content/riddles.js の RIDDLE_K）。周波数 ＝ K ÷ 長さ
import { RIDDLE_K } from './riddles.js';

export const FINAL_K = RIDDLE_K;

// 門（2026-11-27 発案者と決定：案3「章をたどって段を上げ、最後に逆向き」）。
// 門ごとに前の章をたどる：盾＝第1章（2本の比）、剣＝第2章（三和音）、鎧＝第3章（光と影）。
// - given：門の辺2本（選べない）。answer：開く弦（謎の答えと同じ長さ）
// - loose：その門のそばに置かれた弦（わな。半音違い・オクターブ違いの同音など。その門でだけ選べ、差し出すとなくなる）
// - 門の響き（下の gateSound。「門の響きを聞く」で鳴らす長さ）：ふつうは given＋answer。鎧の門は光の響き（given＋light）を鳴らすが、開くのは鏡写しの影（answer）
// - light：鎧の門の光の弦（第3章の終わりに拾う 10）。差し出すと光の和音が鳴り、門は一瞬光るが開かない
// - buildUp：門の辺2本を先に鳴らしてから3音を鳴らす（盾の門。足りない1本を聞かせる）
// chord は開いたときの響き（説明用。基準は大きさ12の鐘＝ファ4）
export const GATES = Object.freeze([
  Object.freeze({ art: 'shield', name: '盾', given: Object.freeze([6, 12]), answer: 9, loose: Object.freeze([17, 19]), buildUp: true, reward: 6, chord: 'ファ5・ファ4・シ♭4（8度と4度）' }),
  Object.freeze({ art: 'sword', name: '剣', given: Object.freeze([4, 6]), answer: 5, loose: Object.freeze([19, 20]), reward: 6, chord: 'ド6・ファ5・ラ♭5（Fm）' }),
  Object.freeze({ art: 'armor', name: '鎧', given: Object.freeze([12, 15]), answer: 18, light: 10, loose: Object.freeze([17, 19]), reward: 'scroll', chord: 'ファ4・レ♭4・シ♭3（B♭m。門が鳴らすのは光の D♭）' })
]);
// 門の響き（「門の響きを聞く」で鳴らす長さ）
export const gateSound = g => [...g.given, g.light ?? g.answer];

// おとりの辺：第2章・第3章の終わりで、精霊が「もう1本、落ちていた弦」を拾う（Q-13）。
// 2026-11-27：第2章を 7 → 3 に（剣の門で澄んだ「ファ・ド・ファ」が鳴るのに開かない、わなにする）。10 は鎧の門の光の弦
export const DECOY_BY_CHAPTER = Object.freeze({ sword: 3, armor: 10 });

// 扉：同じ長さ2本を直角に開く（報酬の辺6・6）
export const DOOR_EDGE = 6;
