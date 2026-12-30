'use strict';
{
  const E = Niuma, $ = (id) => document.getElementById(id), KEY = 'niuma-v1';
  const byName = Object.fromEntries(E.dishes.map((d) => [d.name, d.id]));

  // ---- 存在這支手機的瀏覽器裡 ----
  const fresh = () => ({ diet: null, cap: 1, pro: false, log: [], out: {}, aff: {}, taste: {} });
  let db = fresh();
  try { db = { ...db, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* 讀不到就從頭開始 */ }
  let kept = true; // 有些手機或無痕模式不讓網頁存東西，存不了要講
  const save = () => { try { const t = JSON.stringify(db); localStorage.setItem(KEY, t); kept = localStorage.getItem(KEY) === t; } catch { kept = false; } $('lost').hidden = kept; dispatchEvent(new Event('niuma:save')); };

  // 凌晨 5 點前算前一天，大夜和加班的人才不會被算成隔天
  const today = () => { const d = new Date(Date.now() - 5 * 36e5); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
  const mins = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  // ---- 引擎需要的狀態 ----
  const S = { aff: new Int8Array(E.N), last: new Int32Array(E.N), out: new Int32Array(E.N), taste: new Int8Array(E.F) }, sc = new Float32Array(E.N);
  function load() {
    S.last.fill(1e9); S.out.fill(1e9); S.aff.fill(0); S.taste.fill(0);
    for (const x of db.log) if (x.name in byName) S.last[byName[x.name]] = x.day;
    for (const k in db.out) if (k in byName) S.out[byName[k]] = db.out[k];
    for (const k in db.aff) if (k in byName) S.aff[byName[k]] = db.aff[k];
    for (const k in db.taste) if (E.KEYS.includes(k)) S.taste[E.KEYS.indexOf(k)] = db.taste[k];
  }
  function keep() {
    const day = today(), near = (d) => day - S.out[d.id] >= 0 && day - S.out[d.id] < 14;
    db.out = Object.fromEntries(E.dishes.filter(near).map((d) => [d.name, S.out[d.id]]));
    db.aff = Object.fromEntries(E.dishes.filter((d) => S.aff[d.id]).map((d) => [d.name, S.aff[d.id]]));
    db.taste = Object.fromEntries(E.KEYS.filter((k, i) => S.taste[i]).map((k) => [k, S.taste[E.KEYS.indexOf(k)]]));
    save();
  }
  load();

  let ctx, now = -1, line = '', gone = [], want = 0, mate = 0, startedAt = 0; // gone：這次換掉的，可以回頭挑。mate：一起吃的人的忌口
  const entry = () => { const x = db.log[db.log.length - 1]; return x && Date.now() - x.at < 216e5 ? x : null; }; // 打卡 6 小時內都算這一餐

  function start() { // 重新想一道
    gone = []; mate = 0; startedAt = Date.now(); begin();
  }
  function begin() {
    ctx = { t: mins(), day: today(), diet: db.diet | mate, eff: 3, rnd: Math.random, f: db.pro ? E.PRO : E.FREE };
    E.begin(S, 0, ctx, sc); for (const i of gone) sc[i] = -1e9;
    next();
  }
  function next() {
    ctx.want = E.WANT[want][1]; ctx.cap = E.CAP[db.cap][1];
    now = E.next(ctx, sc); line = now < 0 ? '' : why(E.dishes[now]);
  }

  // ---- 畫面 ----
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const C = ['sky', 'pink', 'butter', 'peach', 'mint', 'lilac']; // 每種餐點一個顏色，照「想吃哪種」的順序
  const tone = (d) => C[d ? [3, 2, 1, 4, 5].find((i) => E.BITS[d.id] & E.WANT[i][1]) || 0 : 0];
  const chips = (box, names, on, tap) => box.replaceChildren(...names.map((t, i) => { const b = el('button', { className: C[i], textContent: t, onclick: () => tap(i) }); b.setAttribute('aria-pressed', on(i)); return b; }));

  const MAP = { 豆漿店蛋餅: '豆漿店', 早餐店漢堡蛋: '早餐店', 早餐店鐵板麵: '早餐店', 起司蛋吐司: '早餐店', 居酒屋串燒: '居酒屋', 漢堡套餐: '漢堡' };
  function findText(d) {
    if (d.name.startsWith('超商')) return '便利商店';
    if (atHome(d)) return '';
    return MAP[d.name] || d.name.split('配')[0].replace('平價', '');
  }
  const mapUrl = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  const atHome = (d) => d.feat.includes('z') && !d.name.startsWith('超商');
  function openText(d) {
    if (atHome(d)) return '隨時可以';
    if (d.close >= 2880) return '24 小時都有';
    const at = d.close % 1440, left = (at - ctx.t + 1440) % 1440;
    if (left < 60) return `${hhmm(at)} 就關，快去`;
    return at < 300 ? `開到半夜 ${at ? hhmm(at) : '12 點'}` : at < 720 && ctx.t >= 720 ? `開到明早 ${hhmm(at)}` : `通常開到 ${hhmm(at)}`;
  }
  const waitText = (d) => (atHome(d) ? '在家弄' : ['', '買了就走', '要等一下', '要專程去'][d.eff]);

  const avoid = (m) => ['牛', '豬', '海鮮', '辣', '葷的'].filter((x, i) => m >> i & 1).join('、');
  function why(d) { // 只講查得到的理由，沒有就不寫
    if (d.price > ctx.cap) return '這時間沒有符合預算的了，先放寬預算。';
    if (ctx.want && !(E.BITS[d.id] & ctx.want)) return `這時間沒有別的「${E.WANT[want][0]}」了，先放寬。`;
    const out = [], ate = db.log.filter((x) => x.name in byName).map((x) => ({ ...x, feat: E.dishes[byName[x.name]].feat })), last = ate.slice(-14);
    if (db.pro) {
      const same = ate.filter((x) => x.name === d.name), fav = [...d.feat].filter((k) => !'edvtz'.includes(k)).map((k) => [last.filter((x) => x.feat.includes(k)).length, E.FEAT[k]]).sort((a, b) => b[0] - a[0])[0];
      if (same.some((x) => x.rate === 'good')) out.push('你說過這個好吃'); else if (same.length > 1) out.push(`你選過 ${same.length} 次`); else if (fav && fav[0] >= 4) out.push(`最近 ${last.length} 餐你有 ${fav[0]} 餐選${fav[1]}，所以先推這個`);
    }
    for (const k of 'rn') {
      const gap = ctx.day - Math.max(0, ...ate.filter((x) => x.feat.includes(k)).map((x) => x.day));
      if (d.feat.includes(k) && gap > 2 && gap < 30) out.push(`你 ${gap} 天沒吃${k === 'r' ? '米飯' : '麵'}了`);
    }
    if (d.close < 2880 && E.dishes.filter((x) => E.isOpen(x.id, ctx.t)).length < 35) out.push('這時間開著的店不多，這個通常有');
    return out.length ? out.slice(0, 2).join('，') + '。' : '';
  }

  // 牛和馬：選好了就開心，沒得吃就睡著；用哪一版，哪一隻就大一點
  function drawDuo() {
    const mood = { hello: 'look', now: entry() ? 'happy' : now < 0 && db.diet !== null ? 'sleep' : 'look', log: db.log.length ? 'happy' : 'sleep', set: 'look' };
    for (const p in mood) {
      const page = $('p-' + p); page.classList.toggle('pro', db.pro);
      for (const who of ['cow', 'horse']) { const img = page.querySelector('.' + who), src = `img/${who}-${mood[p]}.webp`; if (img.getAttribute('src') !== src) img.src = src; }
    }
  }
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const move = (...transform) => { if (!still.matches) document.querySelectorAll('#p-now .cow,#p-now .horse').forEach((x) => x.animate({ transform }, { duration: 480, easing: 'ease-in-out' })); };

  function drawCard(print) {
    const c = $('card'), done = entry();
    drawDuo(); $('tune').hidden = !!done || db.diet === null;
    const slip = el('div', { className: 'slip' + (print ? ' in' : '') }), patch = (cls, ...kids) => el('div', { className: 'patch ' + cls }, ...kids);
    if (db.diet === null) { // 第一次先問忌口
      let m = 0; const box = el('div', { className: 'chips' }); box.style.setProperty('--n', 3);
      const draw = () => { chips(box, E.DIET.map((d) => d[0]), (i) => !!(m >> i & 1), (i) => { m ^= 1 << i; draw(); }); ok.textContent = m ? '記住了，開飯' : '都吃，開飯'; };
      const ok = el('button', { className: 'key', onclick: () => { db.diet = m; save(); start(); drawAll(true); } });
      draw();
      box.style.padding = '10px 4px 0';
      slip.append(patch('butter', el('p', { className: 'when', textContent: '先問一次，之後都記得' }), el('h2', { className: 'dish', textContent: '有不吃的嗎？', style: 'margin:2px 0 0' })), box, el('div', { className: 'act' }, ok));
    } else if (done) {
      const d = E.dishes[byName[done.name]], q = d && findText(d), cvs = done.name.startsWith('超商'); // 選超商的時候沒有開過地圖
      slip.append(patch(tone(d), el('p', { className: 'when', textContent: '這一餐就吃' }), el('h2', { className: 'dish', textContent: done.name, style: `--len:${done.name.length + 2.8}` }), el('div', { className: 'stamp' }, '已打卡', el('br'), done.time)));
      const act = el('div', { className: 'act' });
      if (q) act.append(el('a', { className: 'go', href: mapUrl(q), target: '_blank', rel: 'noopener', textContent: cvs ? '找附近的超商' : '再開一次地圖' }));
      act.append(el('button', { className: 'sub', textContent: '反悔，重選', onclick: () => { db.log = db.log.filter((x) => x !== done); load(); save(); start(); drawAll(true); } }));
      slip.append(el('p', { className: 'why', textContent: (cvs ? '超商通常 24 小時都開。' : q ? '先看地圖上有沒有開。' : '家裡弄就好，材料超商買得到。') + (done.no ? `${q ? '點的時候' : '材料'}避開${avoid(done.no)}。` : '') }), act);
    } else if (now < 0) {
      slip.append(patch('lilac', el('p', { className: 'when', textContent: '都看過一輪了' }), el('h2', { className: 'dish', textContent: '沒別的了', style: 'margin:2px 0 0' })), el('p', { className: 'why', textContent: '放寬預算或想吃的方向，或從剛剛換掉的挑一個。' }), el('div', { className: 'act' }, el('button', { className: 'key', textContent: '重新來一輪', onclick: () => { start(); drawAll(true); } })), old());
    } else {
      const d = E.dishes[now], h = Math.floor(ctx.t / 60), q = d.name.startsWith('超商') ? '' : findText(d); // 要去店裡的，按下去同時打卡和開地圖
      slip.append(
        patch(tone(d), el('p', { className: 'when', textContent: (h >= 5 && h < 11 ? '這一餐吃' : h >= 11 && h < 16 ? '中午吃' : '今晚吃') + (ctx.diet ? `（避開${avoid(ctx.diet)}）` : '') }),
        el('h2', { className: 'dish', textContent: d.name, style: `--len:${d.name.length}` }),
        el('div', { className: 'facts' }, el('span', { textContent: `約 ${d.price} 元` }), el('span', { textContent: waitText(d) }), el('span', { textContent: openText(d) }))),
        el('p', { className: 'why', textContent: line }),
        el('div', { className: 'act pair' },
          q ? el('a', { className: 'key', id: 'yes', href: mapUrl(q), target: '_blank', rel: 'noopener', onclick: yes }, '就吃這個', el('small', { textContent: '順便開地圖找店' })) : el('button', { className: 'key', id: 'yes', textContent: '就吃這個', onclick: yes }),
          el('button', { className: 'sub', id: 'no', textContent: '換一個', onclick: no })), old());
    }
    c.replaceChildren(slip);
  }

  const drop = () => { if (now >= 0) { sc[now] = -1e9; if (!gone.includes(now)) gone.push(now); } };
  const old = () => { // 剛剛換掉的，點一下就回到那張
    const list = gone.filter((i) => i !== now && E.allowed(i, ctx.diet)).reverse(), box = el('div', { className: 'old', hidden: !list.length }, '剛剛換掉的');
    box.append(...list.map((i) => el('button', { className: tone(E.dishes[i]), textContent: `${E.dishes[i].name} ${E.dishes[i].price}`, onclick: () => { drop(); now = i; line = ''; drawCard(true); } })));
    return box;
  };
  function yes() {
    const d = E.dishes[now];
    if (gone.includes(now)) E.unskip(S, 0, now, ctx);
    if (db.pro) E.learn(S, 0, now, 'yes');
    db.log.push({ at: Date.now(), day: today(), time: hhmm(mins()), name: d.name, price: d.price, no: ctx.diet }); db.log = db.log.slice(-5000); /* 十幾年份 */
    S.last[now] = today(); want = 0; keep(); drawAll(); move('none', 'translateY(-16px) scale(.97,1.04)', 'none', 'translateY(-6px)', 'none');
  }
  function no() {
    if (!gone.includes(now)) { E.skip(S, 0, now, ctx, sc); keep(); } // 回頭看過的，再換掉一次不重複扣分
    drop(); next(); drawCard(true); move('none', 'rotate(-5deg)', 'rotate(5deg)', 'rotate(-4deg)', 'none'); // 搖搖頭
  }

  function drawTune() {
    chips($('want'), E.WANT.map((w) => w[0]), (i) => i === want, (i) => { want = i; next(); drawTune(); drawCard(true); });
    chips($('cap'), E.CAP.map((x) => x[0].replace(' ', ' 元')), (i) => i === db.cap, (i) => { db.cap = i; save(); next(); drawTune(); drawCard(true); });
    $('mates').hidden = !db.pro;
    chips($('mate'), E.DIET.map((d) => d[0]), (i) => !!(mate >> i & 1), (i) => { mate ^= 1 << i; begin(); drawTune(); drawCard(true); });
  }

  // 付費版：今天打完卡，再問一句上次那餐好不好吃，不擋著今天的決定
  function drawRate() {
    const x = db.log[db.log.length - 2], box = $('rate');
    box.hidden = !(db.pro && entry() && x && !x.rate && x.name in byName);
    if (box.hidden) return;
    const row = el('div', { className: 'chips' }); row.style.setProperty('--n', 3);
    chips(row, ['好吃', '普通', '踩雷'], () => false, (i) => { x.rate = ['good', 'ok', 'bad'][i]; if (i !== 1) { E.learn(S, 0, byName[x.name], x.rate); keep(); } save(); drawRate(); });
    box.replaceChildren(`${x.day === today() ? '上一餐' : x.day === today() - 1 ? '昨天' : date(x.day) + ' '}的${x.name}怎麼樣？`, row);
  }

  const date = (day) => { const d = new Date(day * 864e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
  function drawLog() {
    const box = $('log'), L = [...db.log].reverse().slice(0, 31), sum = L.reduce((a, x) => a + x.price, 0);
    if (!L.length) return box.replaceChildren(el('h2', { textContent: '出勤卡是空的' }), el('p', { textContent: '按「就吃這個」就會打卡。這幾天吃過的，會先不推。' }));
    const body = el('tbody');
    for (const x of L) {
      body.append(el('tr', { className: tone(E.dishes[byName[x.name]]) }, el('td', { textContent: `${date(x.day)} ${'日一二三四五六'[(x.day + 4) % 7]}` }), el('td', { textContent: x.time }), el('td', { textContent: x.name }), el('td', { textContent: x.price }),
        el('td', {}, el('button', { textContent: '×', ariaLabel: `刪掉 ${x.name}`, onclick: () => { db.log = db.log.filter((y) => y !== x); load(); save(); drawLog(); drawDuo(); } }))));
    }
    box.replaceChildren(el('h2', { textContent: '出勤卡' }), el('p', { textContent: `最近 ${L.length} 餐，約 ${sum.toLocaleString()} 元。` }),
      el('table', {}, el('thead', {}, el('tr', {}, ...['日期', '打卡', '吃了', '元', ''].map((t) => el('th', { textContent: t })))), body));
  }

  function drawSet() {
    chips($('diet'), E.DIET.map((d) => d[0]), (i) => !!((db.diet || 0) >> i & 1), (i) => { db.diet = (db.diet || 0) ^ (1 << i); save(); start(); drawSet(); });
    const plan = (pro, name, tag, lines) => { const b = el('button', { className: 'plan ' + (pro ? 'sky' : 'pink'), onclick: () => setPro(pro) }, el('img', { src: `img/${pro ? 'horse' : 'cow'}-${db.pro === pro ? 'happy' : 'look'}.webp`, alt: '' }), el('b', { textContent: name }), el('strong', { textContent: tag }), ...lines.map((t) => el('span', { textContent: t }))); b.setAttribute('aria-pressed', db.pro === pro); return b; };
    const t = E.KEYS.map((k, i) => [S.taste[i], E.FEAT[k], k]).filter((x) => !'v'.includes(x[2]) && Math.abs(x[0]) >= 6).sort((a, b) => b[0] - a[0]);
    const likes = t.filter((x) => x[0] > 0).slice(0, 3).map((x) => x[1]), hates = t.filter((x) => x[0] < 0).slice(-3).map((x) => x[1]);
    $('plans').replaceChildren(el('h2', { textContent: '牛版、馬版' }), el('p', { textContent: '試用期兩種都能用，不收錢，點一下就換。' }),
      el('div', { className: 'plans' }, plan(false, '牛版', '免費', ['打開就有答案', '避開忌口，還有最近吃過、換掉的', '只推這時間通常有開的', '換幾次都可以，也能回頭挑']), plan(true, '馬版', '付費，試用中', ['牛版有的都有', '記得你的口味，越用越準', '會問上一餐好不好吃', '有人一起吃，先避開他們的忌口'])),
      ...(db.pro ? [el('p', { style: 'margin-top:12px', textContent: likes.length || hates.length ? `目前覺得你${likes.length ? `喜歡${likes.join('、')}` : ''}${likes.length && hates.length ? '，' : ''}${hates.length ? `不太愛${hates.join('、')}` : ''}。` : '還不認識你的口味，多打幾天卡就會準。' })] : []));
  }
  function setPro(on) {
    if (db.pro === on) return;
    db.pro = on;
    if (on && !Object.keys(db.taste).length) { for (const x of db.log) if (x.name in byName) E.learn(S, 0, byName[x.name], 'yes'); keep(); } // 第一次換馬版，先看過出勤卡
    save(); start(); drawAll();
  }

  function drawAll(print) {
    $('ver').textContent = db.pro ? '馬版（試用）' : '牛版（免費）';
    drawRate(); drawTune(); drawCard(print); drawLog(); drawSet();
  }
  function go(p) {
    for (const k of ['hello', 'now', 'log', 'set']) $('p-' + k).hidden = k !== p;
    document.querySelectorAll('nav button').forEach((b) => (b.dataset.go === p ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    scrollTo(0, 0);
  }
  document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => { if (b.dataset.go === 'now') drawAll(); go(b.dataset.go); }));
  $('ver').onclick = () => go('set');
  let sure = 0;
  $('wipe').onclick = () => {
    if (Date.now() - sure > 5000) { sure = Date.now(); $('wipe').textContent = '再按一次就清掉'; $('wipe-t').textContent = '清掉就找不回來了。'; setTimeout(() => { $('wipe').textContent = '全部清掉'; $('wipe-t').textContent = '清掉出勤卡、口味和忌口。'; }, 5000); return; }
    db = fresh(); sure = 0; want = 0; save(); load(); start(); drawAll(); go('now');
  };

  // 別的分頁或雲端（cloud.js）換了紀錄，就重讀一次
  const reread = () => { db = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; load(); start(); drawAll(); };
  addEventListener('storage', (e) => { if (e.key === KEY) reread(); });
  addEventListener('niuma:cloud', reread);

  // 換天或放太久再打開，就重新想一道
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !entry() && (ctx.day !== today() || Date.now() - startedAt > 6e5)) { want = 0; start(); drawAll(true); } });
  // 登入了才能用。沒登入過，或舊版登入過、還沒按同意的，先到登入畫面（登入在 cloud.js）
  let hello = true; try { hello = !localStorage.getItem('niuma-v1-cloud') || !localStorage.getItem('niuma-v1-ok'); } catch { /* 存不了東西的手機，登入也記不住 */ }
  addEventListener('niuma:hello', () => go('hello'));
  save(); start(); drawAll(); go(hello ? 'hello' : 'now');
  for (const n of ['cow-happy', 'horse-happy']) new Image().src = `img/${n}.webp`; // 先載好，選好的時候才不會閃一下
}
