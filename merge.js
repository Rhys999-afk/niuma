// 兩份紀錄怎麼合成一份。都用 JSON 字串進出，一樣就不用動。
// base 是上次跟雲端一致的那份（第一次登入是 null），mine 是這支手機的，theirs 是雲端的
export const three = (base, mine, theirs) => (!theirs || theirs === base || theirs === mine ? mine : mine === base ? theirs : merge(base, mine, theirs));

const EMPTY = { diet: null, cap: 1, pro: false, log: [], out: {}, aff: {}, taste: {} };
const clamp = (v) => Math.max(-127, Math.min(127, v)); // 跟 engine.js 的學習值同一個範圍

function merge(base, mine, theirs) {
  const [b, m, t] = [base, mine, theirs].map((x) => ({ ...structuredClone(EMPTY), ...JSON.parse(x || '{}') }));
  // 設定：這支手機改過的算數，沒改的照雲端。第一次登入時兩邊的忌口都留，寧可多避
  for (const k of ['diet', 'cap', 'pro']) if (m[k] !== b[k]) t[k] = !base && k === 'diet' ? t.diet | m.diet : m[k];
  // 口味是累加的分數，把這支手機多學到的加上去
  for (const k of ['aff', 'taste']) for (const n of Object.keys({ ...b[k], ...m[k] })) t[k][n] = clamp((t[k][n] || 0) + (m[k][n] || 0) - (b[k][n] || 0));
  // 換掉的日子取比較近的
  for (const n in m.out) t.out[n] = Math.max(t.out[n] || 0, m.out[n]);
  // 出勤卡：兩邊的都留，但這支手機刪掉的就不要再跑回來
  const old = new Set(b.log.map((x) => x.at)), my = new Map(m.log.map((x) => [x.at, x])), their = new Set(t.log.map((x) => x.at));
  t.log = [
    ...t.log.filter((x) => my.has(x.at) || !old.has(x.at)).map((x) => ({ ...my.get(x.at), ...x })),
    ...m.log.filter((x) => !old.has(x.at) && !their.has(x.at)),
  ].sort((x, y) => x.at - y.at);
  return JSON.stringify(t);
}
