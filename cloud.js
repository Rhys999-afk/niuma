// 登入和雲端紀錄。紀錄永遠先存在這支手機（app.js），登入後再跟雲端對一份，沒登入也能用。
import config from './config.js';
import { three } from './merge.js';

const KEY = 'niuma-v1', LINK = 'niuma-v1-cloud'; // LINK 是 { uid, data }：上次跟雲端一致的那份
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';

// 從 LINE 點進來：裡面登不了 Google，紀錄也只會留在 LINE 裡，一打開就請它換瀏覽器開
if (/ Line\//.test(navigator.userAgent) && !location.search.includes('openExternalBrowser')) location.replace('?openExternalBrowser=1');

if (config) {
  const [{ initializeApp }, A, F] = await Promise.all(['app', 'auth', 'firestore-lite'].map((x) => import(`${SDK}${x}.js`)));
  const app = initializeApp(config), auth = A.getAuth(app), store = F.getFirestore(app);
  let user = null, saved = '', note = '';

  // ---- 對一次紀錄。排隊做，還沒輪到的合併成一次 ----
  let line = Promise.resolve(), next = null;
  const sync = () => (next ??= line = line.then(() => { next = null; return once(); }));
  async function once() {
    const who = user;
    if (!who) return true;
    try {
      if (!navigator.onLine) throw 0; // 沒網路就別等，直接講
      const link = JSON.parse(localStorage.getItem(LINK)), base = link && link.data, mine = localStorage.getItem(KEY), ref = F.doc(store, 'users', who.uid);
      const agreed = await F.runTransaction(store, async (t) => {
        const cloud = (await t.get(ref)).data()?.data, to = three(base, mine, cloud);
        if (to && to !== cloud) t.set(ref, { data: to, at: F.serverTimestamp() });
        return to;
      });
      if (user !== who) return true;
      const now = localStorage.getItem(KEY), all = three(mine, now, agreed); // 等雲端的時候，他可能又按了
      localStorage.setItem(LINK, JSON.stringify({ uid: who.uid, data: agreed }));
      if (all !== now) { localStorage.setItem(KEY, all); dispatchEvent(new Event('niuma:cloud')); }
      if (all !== agreed) sync();
      saved = new Date().toTimeString().slice(0, 5); note = '';
    } catch { saved = ''; note = '還沒存到雲端，連上網會自己補存。'; }
    draw();
    return !note;
  }

  // ---- 登入、登出 ----
  async function login() {
    note = '';
    try { await A.signInWithPopup(auth, new A.GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' })); }
    catch (e) {
      note = /network/.test(e.code) ? '現在連不上網，等一下再試。' : '登入沒完成，再按一次。還是不行，就用 Chrome 或 Safari 打開這個網址登入。';
      draw();
    }
  }
  async function logout() {
    if (!await sync()) { note = '還有紀錄沒存到雲端，連上網再登出。'; return draw(); }
    await A.signOut(auth);
    localStorage.removeItem(KEY); localStorage.removeItem(LINK); dispatchEvent(new Event('niuma:cloud'));
  }

  // ---- 畫面：頁首的「登入」，和設定頁最上面那張卡 ----
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const card = document.getElementById('account'), top = document.getElementById('login');
  top.onclick = () => document.querySelector('nav [data-go=set]').click();
  function draw() {
    top.hidden = !!user; card.hidden = false;
    card.replaceChildren(...(user ? [
      el('h2', { textContent: '已登入' }),
      el('p', { textContent: `${user.email}${saved ? `，${saved} 已存到雲端` : ''}` }),
      el('p', { textContent: note }),
      el('button', { className: 'sub', textContent: '登出', onclick: logout }),
      el('p', { className: 'fine', textContent: '登出會清空這支手機，紀錄都在雲端，登入就回來。' }),
    ] : [
      el('h2', { textContent: '把紀錄存到雲端' }),
      el('p', { textContent: '登入後，出勤卡、忌口和口味換手機也還在。不登入也能用，只是紀錄只留在這支手機。' }),
      el('p', { textContent: note }),
      el('button', { className: 'sub', textContent: '用 Google 帳號登入', onclick: login }),
      el('p', { className: 'fine', textContent: '別的使用者看不到你的紀錄，管理這個 app 的人在後台看得到。' }),
    ]));
  }

  A.onAuthStateChanged(auth, (u) => {
    user = u; saved = note = '';
    const link = JSON.parse(localStorage.getItem(LINK));
    if (u && link && link.uid !== u.uid) { localStorage.removeItem(KEY); localStorage.removeItem(LINK); dispatchEvent(new Event('niuma:cloud')); } // 換了帳號，前一個人的紀錄不帶過來
    draw(); sync();
  });
  addEventListener('niuma:save', sync);
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
}
