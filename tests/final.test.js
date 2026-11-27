// 最終章（src/content/final.js・src/game/final-play.js）
import test from 'node:test';
import assert from 'node:assert/strict';
import { GATES, FINAL_K, DECOY_BY_CHAPTER, gateSound } from '../src/content/final.js';
import { FinalPlay, missingFrom, startHand, checkGates } from '../src/game/final-play.js';
import { RIDDLES } from '../src/content/riddles.js';
import { BELL_HZ } from '../src/content/story.js';
import { len, closes } from '../src/core/length.js';

const right = { shield: 9, sword: 5, armor: 18 };
const decoys = Object.values(DECOY_BY_CHAPTER);
// 決まった並びにする乱数（テスト用）
const fixedRandom = () => { let x = 0.37; return () => (x = (x * 9301 + 0.4927) % 1); };
const idOf = (p, n) => p.choices().find(c => !c.door && c.n === n)?.id;

test('C-03（2026-11-27 改訂）：各門で正しい武具を使えば三角形が閉じ、その門で選べる弦のうち開くのはちょうど1本', () => {
  for (const c of checkGates(startHand(right, decoys))) {
    assert.ok(c.closes, `門${c.gate + 1}`);
    assert.equal(c.answers, 1, `門${c.gate + 1}`);
    assert.equal(c.looseAnswers, 0, `門${c.gate + 1}：そばの弦に正解を置かない`);
  }
  // 謎の答えと門の答えが同じ長さ
  for (const g of GATES) assert.equal(RIDDLES[g.art].answer, g.answer, g.art);
  // おとりの辺も、どこかの門で閉じる（聞き比べないと選べない）
  for (const n of decoys) assert.ok(GATES.some(g => closes([...g.given, n].map(x => len(x)))), `おとり ${n}`);
});

test('門の作り（2026-11-27 発案者：案3）：盾＝2本の比、剣＝三和音（Fm）、鎧＝光を鳴らし影で開く', () => {
  const [shield, sword, armor] = GATES;
  assert.deepEqual([shield.given, shield.answer], [[6, 12], 9]);
  assert.deepEqual([sword.given, sword.answer], [[4, 6], 5]);
  assert.deepEqual([armor.given, armor.answer, armor.light], [[12, 15], 18, 10]);
  // 鎧の門が鳴らすのは光（12・15・10）、開くのは鏡写しの影（12・15・18）。どちらも閉じる
  assert.deepEqual(gateSound(armor), [12, 15, 10]);
  assert.ok(closes([12, 15, 10].map(n => len(n))) && closes([12, 15, 18].map(n => len(n))));
  // そばの弦には、半音違いとオクターブ違いの同音を置く（盾：シ3・ラ3、剣：ラ3・ラ♭3、鎧：シ3・ラ3）
  assert.deepEqual(GATES.map(g => g.loose), [[17, 19], [19, 20], [17, 19]]);
});

test('最終章：基準の音は鐘と同じ（盾の門の答え 9 ＝ 鐘9 のシ♭）', () => {
  assert.ok(Math.abs(FINAL_K / 9 - BELL_HZ[9]) < 1e-9);
  assert.ok(Math.abs(FINAL_K / 6 - BELL_HZ[6]) < 1e-9);
});

test('最終章：正しい武具で3つの門が開き、報酬の辺6・6で扉が直角に開く', () => {
  const p = new FinalPlay({ artifacts: right, decoys, random: fixedRandom() });
  assert.deepEqual(p.missing(), []);
  for (const g of GATES) assert.equal(p.offerChoice(idOf(p, g.answer)).result, 'open');
  assert.ok(p.atDoor && p.scroll);
  const sixes = p.hand.map((h, i) => (h.door && h.n === 6 ? i : -1)).filter(i => i >= 0);
  assert.equal(sixes.length, 2);
  assert.ok(p.openDoor(sixes[0], sixes[1]));
});

test('最終章：選べる弦は手持ち＋その門のそばの弦。並びは混ぜ、正解は前の門と同じ位置に来ない', () => {
  for (let seed = 0; seed < 30; seed++) {
    let x = seed / 30 + 0.013;
    const p = new FinalPlay({ artifacts: right, decoys, random: () => (x = (x * 7.31 + 0.137) % 1) });
    let last = -1;
    for (const g of GATES) {
      const list = p.choices().filter(c => !c.door);
      assert.deepEqual(list.filter(c => c.loose).map(c => c.n).sort((a, b) => a - b), [...g.loose].sort((a, b) => a - b));
      const at = list.findIndex(c => c.n === g.answer && !c.loose);
      assert.notEqual(at, last, `種 ${seed}：門 ${g.name}`);
      last = at;
      p.offerChoice(list[at].id);
    }
  }
});

test('最終章：そばの弦を差し出すとなくなり、門は開かない。鎧の門で光の弦 10 を出すと light（光るが開かない）', () => {
  const p = new FinalPlay({ artifacts: right, decoys, random: fixedRandom() });
  const loose = p.choices().find(c => c.loose);
  const r = p.offerChoice(loose.id);
  assert.equal(r.result, 'wrong');
  assert.deepEqual(r.zap, []);
  assert.ok(!p.choices().some(c => c.id === loose.id));
  p.offerChoice(idOf(p, 9)); p.offerChoice(idOf(p, 5));
  const light = p.offerChoice(idOf(p, 10));
  assert.equal(light.result, 'wrong');
  assert.equal(light.light, true);
  assert.equal(p.offerChoice(idOf(p, 18)).result, 'open');
});

test('最終章：間違えた辺もなくなり、この先が解けなくなったら足りない武具を返す（ZAP）。扉用は門に使えない', () => {
  const p = new FinalPlay({ artifacts: right, decoys, random: fixedRandom() });
  assert.deepEqual(p.offerChoice(idOf(p, 3)).zap, []); // 拾った弦 3：まだ解ける
  p.offerChoice(idOf(p, 9)); // 盾の門が開く
  const door = p.hand.find(h => h.door);
  assert.throws(() => p.offerChoice(door.id));
  // 剣の門で 18（鎧の答え）を使うと、鎧の門が解けなくなる
  assert.deepEqual(p.offerChoice(idOf(p, 18)).zap, ['armor']);
});

test('最終章：謎で間違えた長さを持ち帰ると、入った時点で足りない武具が分かる', () => {
  assert.deepEqual(missingFrom(0, startHand({ shield: 8, sword: 5, armor: 17 }, decoys)), ['shield', 'armor']);
});
