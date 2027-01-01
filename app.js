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

  // 幾個人一起吃：大人、小朋友、兩個人以上時的預算。只記在這支手機，不跟紀錄一起存
  const WHO = 'niuma-v1-who', alone = { a: 1, k: 0, cap: 4 }, STEP = [0, 1, 2, 4, 5, 6, 3]; // STEP：預算從便宜到貴，最後是「不管」
  let who = { ...alone };
  try { who = { ...who, ...JSON.parse(localStorage.getItem(WHO)) }; } catch { /* 讀不到就當一個人 */ }
  const keepWho = () => { try { localStorage.setItem(WHO, JSON.stringify(who)); } catch { /* 存不了，這次還是能用 */ } };
  const people = () => who.a + who.k, cap = () => (people() > 1 ? who.cap : db.cap);
  const setCap = (i) => { if (people() > 1) { who.cap = i; keepWho(); } else { db.cap = i; save(); } };
  const party = () => (who.k ? 4 : 0) + Math.min(people(), 3); // 一個人、兩個人、一群人，有沒有小朋友，推的不一樣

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

  let ctx, trio = [], line = '', gone = [], from = 0, want = 0, mate = 0, startedAt = 0; // trio：現在給的三道。gone：這次換掉的，可以回頭挑。mate：一起吃的人的忌口
  const entry = () => { const x = db.log[db.log.length - 1]; return x && Date.now() - x.at < 216e5 ? x : null; }; // 打卡 6 小時內都算這一餐

  function start() { // 重新想三道
    gone = []; mate = 0; startedAt = Date.now(); begin();
  }
  function begin() {
    ctx = { t: mins(), day: today(), diet: db.diet | mate | (who.k ? E.KID : 0), n: people(), eff: 3, rnd: Math.random, f: db.pro ? E.PRO : E.FREE };
    E.begin(S, 0, ctx, sc); for (const i of gone) sc[i] = -1e9;
    next();
  }
  function next() {
    ctx.from = E.FROM[from][1]; ctx.want = E.WANT[want][1]; [, ctx.cap, ctx.floor = 0] = E.CAP[cap()];
    trio = E.three(ctx, sc); line = why(trio.map((i) => E.dishes[i]));
  }

  // ---- 畫面 ----
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const C = ['sky', 'pink', 'butter', 'peach', 'mint', 'lilac']; // 每種餐點一個顏色，照「飯、麵還是湯」的順序
  const tone = (d) => C[d ? E.KIND[d.id] : 0];
  const chips = (box, names, on, tap) => box.replaceChildren(...names.map((t, i) => { const b = el('button', { className: C[i % 6], textContent: t, onclick: () => tap(i) }); b.setAttribute('aria-pressed', on(i)); return b; }));

  const MAP = { 豆漿店蛋餅: '豆漿店', 早餐店漢堡蛋: '早餐店', 早餐店鐵板麵: '早餐店', 起司蛋吐司: '早餐店', 居酒屋串燒: '居酒屋', 漢堡套餐: '漢堡',
    自助百匯吃到飽: 'Buffet 吃到飽', 飯店百匯吃到飽: '飯店 Buffet', 日料百匯吃到飽: '日式 Buffet', 牛排配自助吧: '牛排館', 和風牛排套餐: '日式牛排', 海陸雙拼排餐: '牛排 龍蝦', 香煎鴨胸排餐: '法式餐酒館', 油封鴨腿: '法式餐酒館', 餐酒館料理: '餐酒館', 法式套餐: '法式餐廳', 法式無菜單料理: '法式餐廳', 義式套餐料理: '義大利餐廳', 美式拼盤大餐: '美式餐廳', 美式龍蝦堡: '龍蝦堡', 香煎魚排套餐: '西餐廳', 蔬食排餐套餐: '蔬食餐廳', 素食合菜: '素食餐廳', 生蠔拼盤: '生蠔',
    台菜合菜: '台菜餐廳', 台菜桌菜: '台菜餐廳', 宴席桌菜: '宴會餐廳', 客家合菜: '客家菜', 泰式合菜: '泰式料理', 海鮮合菜: '海鮮餐廳', 飯店中餐合菜: '飯店 中餐廳', 活蝦料理: '活蝦餐廳', 螃蟹料理: '螃蟹 海鮮餐廳', 鮑魚海味桌菜: '粵菜餐廳', 粵菜合菜: '粵菜餐廳', 港式海鮮大餐: '港式海鮮餐廳',
    日式合菜: '日本料理', 握壽司配生魚片: '日本料理 壽司', 頂級海鮮丼: '海鮮丼', 頂級和牛燒肉: '和牛燒肉', 高級鐵板燒: '鐵板燒', 韓定食: '韓式料理', 韓式牛排骨: '韓式烤肉', 泰式海鮮大餐: '泰式料理', 月亮蝦餅配炒飯: '泰式料理', 土耳其烤肉拼盤: '土耳其料理' };
  // 菜名直接搜可能找不到店的，改搜哪種店
  const SHOP = [[/餐盒|五穀飯便當|溫野菜/, '健康餐盒'], [/牛排套餐|牛小排套餐|戰斧|熟成牛排/, '牛排館'], [/波奇碗/, '波奇碗'], [/沙拉/, '沙拉'], [/義大利麵|燉飯|千層麵|通心粉/, '義大利麵'], [/[^養烤]三明治$|貝果|帕尼尼|早午餐|酪梨吐司|燕麥碗/, '早午餐'], [/^番茄鍋|^昆布鍋/, '涮涮鍋'], [/鮭魚排|紅酒燉|濃湯|羅宋湯/, '西餐廳'], [/德國|德式/, '德國料理'], [/西班牙/, '西班牙料理'], [/塔可|墨西哥/, '墨西哥料理'],
    [/口袋餅|鷹嘴豆|土耳其|中東/, '中東料理'], [/叻沙|椰漿|粿條|福建炒蝦|娘惹|馬來|新加坡/, '星馬料理'], [/菲律賓/, '菲律賓料理'], [/緬甸/, '緬甸料理'], [/尼泊爾/, '尼泊爾料理']];
  function findText(d) {
    if (d.name.startsWith('超商')) return '便利商店';
    if (atHome(d)) return '';
    return MAP[d.name] || { 尼: '印尼料理', 印: '印度料理' }[d.from[0]] || (SHOP.find((x) => x[0].test(d.name)) || [])[1] || d.name.split('配')[0].replace(/平價|合菜$|套餐$/, '');
  }
  const mapUrl = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  const atHome = (d) => d.feat.includes('z') && !d.name.startsWith('超商');
  function openText(d) {
    if (atHome(d)) return '隨時可以';
    if (d.close >= 2880) return '24 小時都有';
    const at = d.close % 1440, left = (at - ctx.t + 1440) % 1440;
    if (left < 60) return `${hhmm(at)} 就關`;
    return at < 300 ? `開到半夜 ${at ? hhmm(at) : '12 點'}` : at < 720 && ctx.t >= 720 ? `開到明早 ${hhmm(at)}` : `通常開到 ${hhmm(at)}`;
  }
  const waitText = (d) => (atHome(d) ? '在家弄' : ['', '買了就走', '要等一下', '要專程去'][d.eff]);

  const avoid = (m) => ['牛', '豬', '海鮮', '辣', '葷的'].filter((x, i) => m >> i & 1).join('、');
  function why(three) { // 湊不到三道、放寬過的先講，不然就講其中一道的理由
    if (ctx.from && three.some((d) => !(E.TYPE[d.id] & ctx.from))) return `這時間沒有別的「${E.FROM[from][0]}」了，先補別類的。`;
    if (three.some((d) => d.price > ctx.cap)) return '這時間符合預算的不夠三道，先放寬預算。';
    if (three.some((d) => d.price <= ctx.floor)) return '這時間這個價位的不夠三道，先補便宜一點的。';
    if (ctx.want && three.some((d) => !(E.BITS[d.id] & ctx.want))) return `這時間沒有別的「${E.WANT[want][0]}」了，先放寬。`;
    return three.map((d) => [d.name, reason(d)]).filter((x) => x[1]).map((x) => x.join('：'))[0] || '';
  }
  function reason(d) { // 只講查得到的理由，沒有就不寫
    const out = [], ate = db.log.filter((x) => x.name in byName).map((x) => ({ ...x, feat: E.dishes[byName[x.name]].feat })), last = ate.slice(-14);
    if (db.pro) {
      const same = ate.filter((x) => x.name === d.name), fav = [...d.feat].filter((k) => !'edvtzyiqu'.includes(k)).map((k) => [last.filter((x) => x.feat.includes(k)).length, E.FEAT[k]]).sort((a, b) => b[0] - a[0])[0];
      if (same.some((x) => x.rate === 'good')) out.push('你說過這個好吃'); else if (same.length > 1) out.push(`你選過 ${same.length} 次`); else if (fav && fav[0] >= 4) out.push(`最近 ${last.length} 餐你有 ${fav[0]} 餐選${fav[1]}，所以先推這個`);
    }
    for (const k of 'rn') {
      const gap = ctx.day - Math.max(0, ...ate.filter((x) => x.feat.includes(k)).map((x) => x.day));
      if (d.feat.includes(k) && gap > 2 && gap < 30) out.push(`你 ${gap} 天沒吃${k === 'r' ? '米飯' : '麵'}了`);
    }
    if (d.close < 2880 && E.dishes.filter((x) => E.isOpen(x.id, ctx.t)).length < 150) out.push('這時間開著的店不多，這個通常有');
    return out.length ? out.slice(0, 2).join('，') + '。' : '';
  }

  // 牛和馬：選好了就開心，沒得吃就睡著；用哪一版，哪一隻就大一點
  function drawDuo() {
    drawHerd(entry() ? 'happy' : !trio.length && db.diet !== null ? 'sleep' : 'look');
    const mood = { hello: 'look', log: db.log.length ? 'happy' : 'sleep', set: 'look' };
    for (const p in mood) {
      const page = $('p-' + p); page.classList.toggle('pro', db.pro);
      for (const x of ['cow', 'horse']) { const img = page.querySelector('.' + x), src = `img/${x}-${mood[p]}.webp`; if (img.getAttribute('src') !== src) img.src = src; }
    }
  }
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const slide = () => (still.matches ? 'auto' : 'smooth');
  const move = (...transform) => { if (!still.matches) for (const x of herd.children) x.animate({ transform }, { duration: 480, easing: 'ease-in-out' }); };

  // 幾個人就趴幾隻：大人是牛或馬，小朋友是小牛或小馬，先坐大人中間，再坐兩邊。新來的從上面掉下來，旁邊的讓位
  // 第一隻大的是 logo 的樣子，其他的抽顏色，一起趴的都不同色。圖檔是 cow2、cow3…
  const herd = $('herd'), SIZE = { cow: [620, 548], horse: [560, 589], calf: [440, 429], foal: [380, 507] }, SKIN = { cow: [2, 3, 4, 5, 6], horse: [2, 3, 4, 5, 6], calf: [2, 3, 4, 5], foal: [2, 3, 4, 5] };
  function drawHerd(mood) {
    herd.dataset.mood = mood;
    const page = $('p-now'), [big, small] = db.pro ? ['horse', 'foal'] : ['cow', 'calf']; page.classList.toggle('pro', db.pro);
    if (page.hidden) return; // 看得到的時候才掉
    const gaps = [...Array(who.a + 1)].map(() => []), turn = [...gaps.keys()].slice(1, -1).concat(who.a, 0);
    for (let j = 0; j < who.k; j++) gaps[turn[j % turn.length]].push(small + j);
    const names = gaps.flatMap((g, i) => (i ? [big + (i - 1), ...g] : g)), old = new Map([...herd.children].filter((x) => x.name).map((x) => [x.name, { x, at: x.offsetLeft + x.offsetWidth / 2, w: x.offsetWidth }]));
    const face = (x, m) => { const src = `img/${x.className}${x.dataset.c}-${m}.webp`; if (x.getAttribute('src') !== src) x.src = src; };
    const born = [], now = [];
    for (const name of names) {
      const o = old.get(name); if (o) { now.push(o.x); continue; }
      const kind = name.replace(/\d/, ''), [width, height] = SIZE[kind], x = el('img', { name, className: kind, alt: '', width, height }), left = SKIN[kind].filter((c) => ![...now, ...herd.children].some((y) => y.name && y.className === kind && y.dataset.c === String(c)));
      x.dataset.c = name === big + 0 ? '' : left[Math.floor(Math.random() * left.length)];
      for (const m of ['look', 'happy']) new Image().src = `img/${kind}${x.dataset.c}-${m}.webp`; // 先載好，換表情才不會閃一下
      born.push(x); now.push(x);
    }
    const bye = [...old.values()].filter(({ x }) => !now.includes(x)); // 走掉的：跳起來不見
    for (const { x, at, w } of bye) { x.name = ''; x.style.cssText = `position:absolute;left:${at - w / 2}px;width:${w}px`; if (still.matches) x.remove(); else x.animate({ transform: ['none', 'translateY(-70px) scale(.9)'], opacity: [1, 0] }, { duration: 260, easing: 'ease-in', fill: 'forwards' }).onfinish = () => x.remove(); }
    herd.replaceChildren(...now, ...(still.matches ? [] : bye.map((o) => o.x)));
    for (const x of now) if (!born.includes(x) || still.matches) face(x, mood);
    if (still.matches) return;
    for (const [name, o] of old) if (names.includes(name)) { const dx = o.at - o.x.offsetLeft - o.x.offsetWidth / 2, k = o.w / o.x.offsetWidth; if (dx || k !== 1) o.x.animate({ transform: [`translateX(${dx}px) scale(${k})`, 'none'] }, { duration: 260, easing: 'ease-out', composite: 'add' }); }
    born.forEach((x, i) => {
      face(x, 'happy'); x.style.opacity = 0;
      const top = -herd.offsetTop - herd.offsetHeight - 40, soft = 'ease-in-out';
      x.decode().catch(() => {}).then(() => setTimeout(() => {
        x.style.opacity = '';
        x.animate([{ transform: `translateY(${top}px) scale(.94,1.08)`, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'scale(.94,1.08)', offset: 0.55, easing: 'ease-out' }, { transform: 'scale(1.14,.8)', offset: 0.67, easing: soft }, { transform: 'translateY(-9px) scale(.97,1.05)', offset: 0.83, easing: soft }, { transform: 'none' }], 760).onfinish = () => face(x, herd.dataset.mood);
      }, i * 140));
    });
  }

  function drawCard(print) {
    const c = $('card'), done = entry();
    drawDuo(); $('tune').hidden = $('order').hidden = !!done || db.diet === null;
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
    } else if (!trio.length) {
      slip.append(patch('lilac', el('p', { className: 'when', textContent: '都看過一輪了' }), el('h2', { className: 'dish', textContent: '沒別的了', style: 'margin:2px 0 0' })), el('p', { className: 'why', textContent: '放寬預算或想吃的方向，或從剛剛換掉的挑一個。' }), el('div', { className: 'act' }, el('button', { className: 'key', textContent: '重新來一輪', onclick: () => { start(); drawAll(true); } })), old());
    } else {
      const h = Math.floor(ctx.t / 60), only = avoid(ctx.diet);
      slip.append(el('p', { className: only ? 'when' : 'when plain', textContent: (h >= 5 && h < 11 ? '這一餐吃哪個？' : h >= 11 && h < 16 ? '中午吃哪個？' : '今晚吃哪個？') + (only ? `（避開${only}）` : '') }), ...trio.map(pick),
        el('div', { className: 'act' }, el('button', { className: 'sub', id: 'no', textContent: '換一批', onclick: no })), el('p', { className: 'why', textContent: line }), all(), old());
    }
    c.replaceChildren(slip);
  }

  function pick(i, k) { // 三道各一塊，整塊都能按。要去店裡的，按下去同時打卡和開地圖
    const d = E.dishes[i], q = d.name.startsWith('超商') ? '' : findText(d);
    return el(q ? 'a' : 'button', { className: `patch pick ${tone(d)}`, onclick: () => yes(i), ...(k ? {} : { id: 'yes' }), ...(q ? { href: mapUrl(q), target: '_blank', rel: 'noopener' } : {}) },
      el('span', { className: 'dish', textContent: d.name, style: `--len:${d.name.length}` }), el('span', { className: 'eat' }, '就吃', el('br'), '這個'),
      el('span', { className: 'facts' }, ...(people() > 1 ? [`每人 ${d.price.toLocaleString()}`, `${people()} 人約 ${all4(d).toLocaleString()} 元`, openText(d).replace(/通常|半夜/, '')] : [`約 ${d.price} 元`, waitText(d), openText(d)]).map((t) => el('span', { textContent: t }))));
  }
  const all4 = (d) => Math.round(d.price * (who.a + who.k / 2) / 10) * 10; // 全部人大約多少，小朋友算半個
  const drop = (i) => { sc[i] = -1e9; if (!gone.includes(i)) gone.push(i); };
  // 清單裡的小塊，點一下就放到第一排，最後一排先收起來
  const chip = (i, cut) => el('button', { className: tone(E.dishes[i]), textContent: `${E.dishes[i].name.replace(cut, '')} ${E.dishes[i].price}`, onclick: () => { if (trio.length > 2) drop(trio.pop()); trio.unshift(i); line = ''; drawCard(true); scrollTo({ top: 0, behavior: slide() }); } });
  function all() { // 選了類別，可以攤開看這一類現在有的全部
    const k = E.FROM[from][0], list = from ? E.dishes.filter((d) => E.TYPE[d.id] & E.FROM[from][1] && !trio.includes(d.id) && E.allowed(d.id, ctx.diet) && E.isOpen(d.id, ctx.t)) : [];
    return el('details', { className: 'all', hidden: !list.length }, el('summary', { textContent: `${k}還有 ${list.length} 種，點開看全部` }), el('div', {}, ...list.map((d) => chip(d.id, k === '超商' ? k : ''))));
  }
  const old = () => { // 剛剛換掉的，可以回頭挑
    const list = gone.filter((i) => !trio.includes(i) && E.allowed(i, ctx.diet)).reverse(), box = el('div', { className: 'old', hidden: !list.length }, '剛剛換掉的');
    box.append(...list.map((i) => chip(i, '')));
    return box;
  };
  function yes(i) {
    const d = E.dishes[i];
    if (S.out[i] === ctx.day) E.unskip(S, 0, i, ctx);
    if (db.pro) E.learn(S, 0, i, 'yes');
    db.log.push({ at: Date.now(), day: today(), time: hhmm(mins()), name: d.name, price: d.price, no: ctx.diet & 31 }); db.log = db.log.slice(-5000); /* 十幾年份 */
    S.last[i] = today(); from = want = 0; keep(); drawAll(); move('none', 'translateY(-16px) scale(.97,1.04)', 'none', 'translateY(-6px)', 'none');
  }
  function no() {
    for (const i of trio) { if (S.out[i] !== ctx.day) E.skip(S, 0, i, ctx, sc); drop(i); } // 今天換掉過的，再換一次不重複扣分
    keep(); next(); drawCard(true); move('none', 'rotate(-5deg)', 'rotate(5deg)', 'rotate(-4deg)', 'none'); // 搖搖頭
  }

  function drawTune() {
    const tap = (set) => (i) => { set(i); next(); drawTune(); drawCard(true); scrollTo({ top: 0, behavior: slide() }); }; // 換好了回到上面看三道
    for (const [id, key, min, max] of [['a', 'a', 1, 6], ['k', 'k', 0, 4]]) {
      $(id).textContent = who[key];
      for (const [b, d, end] of [[$(id + '-less'), -1, min], [$(id + '-more'), 1, max]]) { b.disabled = who[key] === end; b.onclick = () => { const was = party(); who[key] += d; keepWho(); if (party() !== was) begin(); drawTune(); drawCard(party() !== was); }; }
    }
    const at = STEP.indexOf(cap()), name = E.CAP[cap()][0];
    $('tier').textContent = cap() === 3 ? '多少錢都可以' : `${people() > 1 ? '每人' : '一餐'} ${name.replace('1000', '1,000').replace(/ ?(內|以上)?$/, ' 元$1')}`;
    $('less').disabled = !at; $('more').disabled = at === STEP.length - 1;
    $('less').onclick = tap(() => setCap(STEP[at - 1])); $('more').onclick = tap(() => setCap(STEP[at + 1]));
    chips($('from'), E.FROM.map((x) => x[0]), (i) => i === from, tap((i) => { from = i; }));
    chips($('want'), E.WANT.map((w) => w[0]), (i) => i === want, tap((i) => { want = i; }));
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
      el('div', { className: 'plans' }, plan(false, '牛版', '免費', ['打開就有三道可以挑', '避開忌口，還有最近吃過、換掉的', '只推這時間通常有開的', '換幾次都可以，也能回頭挑']), plan(true, '馬版', '付費，試用中', ['牛版有的都有', '記得你的口味，越用越準', '會問上一餐好不好吃', '有人一起吃，先避開他們的忌口'])),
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
    if (p === 'now') drawDuo();
    if (p === 'now' && can && !localStorage.getItem(PUT)) offer();
  }
  document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => { if (b.dataset.go === 'now') drawAll(); go(b.dataset.go); }));
  $('ver').onclick = () => go('set');
  let sure = 0;
  $('wipe').onclick = () => {
    if (Date.now() - sure > 5000) { sure = Date.now(); $('wipe').textContent = '再按一次就清掉'; $('wipe-t').textContent = '清掉就找不回來了。'; setTimeout(() => { $('wipe').textContent = '全部清掉'; $('wipe-t').textContent = '清掉出勤卡、口味、忌口和人數。'; }, 5000); return; }
    db = fresh(); who = { ...alone }; keepWho(); sure = 0; from = want = 0; save(); load(); start(); drawAll(); go('now');
  };

  // ---- 裝到手機桌面：第一次開飯時問一次，之後在設定裡 ----
  const UA = navigator.userAgent, iPhone = /iPhone/.test(UA), PUT = 'niuma-v1-put', box = $('put');
  const inside = navigator.standalone || matchMedia('(display-mode:standalone)').matches, can = !inside && /iPhone|Android/.test(UA); // inside：已經是從桌面圖示打開的
  const SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 6.5 12 3l4 3.5M8 10H5v11h14V10h-3"/></svg>';
  const STEPS = iPhone ? [/CriOS/.test(UA) ? `按網址列右邊的分享 ${SHARE}` : `按下面的分享 ${SHARE}，沒看到就先按 ⋯`, '往下滑，按「加入主畫面」', '有「打開為網頁 App」就關掉，再按「加入」']
    : /SamsungBrowser|EdgA|OPR|Firefox/.test(UA) ? ['打開瀏覽器的選單', '找「安裝」或「新增到主畫面」', '找不到，就改用 Chrome 打開這個網址'] : ['按 Chrome 右上角的 ⋮', '按「安裝並建立捷徑」，有的叫「加到主畫面」', '按「安裝」'];
  let ask = null; // Android 的瀏覽器準備好安裝視窗，會先交給我們，等他按了再叫出來
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; });
  function put(title, text, list, ...buttons) {
    box.replaceChildren(el('img', { src: 'img/icon-192.png', alt: '' }), el('h2', { textContent: title }), ...(list ? [el('ol', {}, ...list.map((t) => el('li', { innerHTML: t })))] : []), el('p', { textContent: text }), el('div', { className: buttons[1] ? 'act pair' : 'act' }, ...buttons));
    if (!box.open) box.showModal();
  }
  const shut = (textContent, className) => el('button', { className, textContent, onclick: () => box.close() });
  const teach = () => put('這樣放到手機桌面', iPhone ? '「打開為網頁 App」開著的話，登入可能會卡住。' : '無痕視窗不能裝，要用一般視窗打開。', STEPS, shut('知道了', 'key'));
  const offer = () => (iPhone ? teach() : put('把牛馬裝到手機桌面？', '之後點圖示就開，不用再找網址。', null, el('button', { className: 'key', textContent: '安裝', onclick: install }), shut('先不用', 'sub')));
  async function install() {
    this.disabled = true;
    for (let i = 0; i < 30 && !ask; i++) await new Promise((f) => setTimeout(f, 100)); // 剛打開的頭幾秒，瀏覽器可能還沒準備好
    try {
      await ask.prompt(); const { outcome } = await ask.userChoice; ask = null;
      if (outcome === 'accepted') put('正在裝，幾秒就好', '桌面沒看到的話，到手機的「應用程式」裡找「牛馬飲食」，按住拉到桌面。', null, shut('知道了', 'key')); else box.close();
    } catch { teach(); } // 瀏覽器沒給安裝視窗，教他自己按
  }
  box.onclose = () => localStorage.setItem(PUT, 1);
  $('put-set').hidden = !can; $('put-go').onclick = offer;
  if (inside) try { localStorage.setItem(PUT, 1); } catch { /* 存不了就算了 */ }
  if (iPhone) document.querySelector('link[rel=manifest]').remove(); // 有它的話，圖示會自成一個 App，跟 Safari 的登入分開，Google 登入可能卡住
  if (navigator.standalone) $('tip').textContent = '這裡登不進去的話，長按桌面圖示刪掉，再加一次，記得把「打開為網頁 App」關掉。';

  // 別的分頁或雲端（cloud.js）換了紀錄，就重讀一次
  const reread = () => { if (!localStorage.getItem(KEY)) { who = { ...alone }; keepWho(); } db = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; load(); start(); drawAll(); };
  addEventListener('storage', (e) => { if (e.key === KEY) reread(); });
  addEventListener('niuma:cloud', reread);

  // 換天或放太久再打開，就重新想三道
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !entry() && (ctx.day !== today() || Date.now() - startedAt > 6e5)) { from = want = 0; start(); drawAll(true); } });
  // 登入了才能用。沒登入過，或舊版登入過、還沒按同意的，先到登入畫面（登入在 cloud.js）
  let hello = true; try { hello = !localStorage.getItem('niuma-v1-cloud') || !localStorage.getItem('niuma-v1-ok'); } catch { /* 存不了東西的手機，登入也記不住 */ }
  addEventListener('niuma:hello', () => go('hello'));
  save(); start(); drawAll(); go(hello ? 'hello' : 'now');
  for (const n of ['cow-happy', 'horse-happy']) new Image().src = `img/${n}.webp`; // 先載好，選好的時候才不會閃一下
}
