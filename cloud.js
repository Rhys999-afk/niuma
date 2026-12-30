// 登入和雲端紀錄。登入了才能用；紀錄先存在這支手機（app.js），再跟雲端對一份，斷線也能用。
import config from './config.js';
import { three } from './merge.js';

const KEY = 'niuma-v1', LINK = 'niuma-v1-cloud', OK = 'niuma-v1-ok'; // LINK 是 { uid, data }：上次跟雲端一致的那份。OK：按過同意
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
const [card, hello, google, tip, leave] = ['account', 'p-hello', 'google', 'tip', 'leave'].map((id) => document.getElementById(id)), TIP = tip.textContent;

if (/ Line\//.test(navigator.userAgent)) {
  // 從 LINE 點進來：裡面登不了 Google，一打開就請它換瀏覽器開。沒換成的，留一顆按鈕給他自己按
  if (!location.search.includes('openExternalBrowser')) location.replace('?openExternalBrowser=1');
  google.firstChild.data = '用手機的瀏覽器打開'; google.lastChild.textContent = 'LINE 裡面登不了 Google';
  tip.textContent = '按了沒反應，就從 LINE 的選單選「用瀏覽器開啟」。';
  google.onclick = () => location.assign(`?openExternalBrowser=1&t=${Date.now()}`); google.disabled = false;
} else if (config) {
  const [{ initializeApp }, A, F] = await Promise.all(['app', 'auth', 'firestore-lite'].map((x) => import(`${SDK}${x}.js`)))
    .catch((e) => { tip.textContent = '現在連不上網，連上以後關掉再打開一次。'; throw e; });
  const app = initializeApp(config), auth = A.getAuth(app), store = F.getFirestore(app);
  let user = null, saved = '', note = '';

  // ---- 對一次紀錄。排隊做，還沒輪到的合併成一次 ----
  let line = Promise.resolve(), next = null;
  const sync = () => (next ??= line = line.then(() => { next = null; return once(); }));
  async function once() {
    const who = user;
    if (!who || !localStorage.getItem(OK)) return true; // 還沒按同意，就先不跟雲端對
    try {
      if (!navigator.onLine) throw 0; // 沒網路就別等，直接講
      const link = JSON.parse(localStorage.getItem(LINK)), base = link && link.data, mine = localStorage.getItem(KEY), ref = F.doc(store, 'users', who.uid);
      const agreed = await F.runTransaction(store, async (t) => {
        const cloud = (await t.get(ref)).data() || {}, to = three(base, mine, cloud.data);
        if (to && (to !== cloud.data || !cloud.ok)) t.set(ref, { data: to, at: F.serverTimestamp(), ok: true }); // ok：他按過同意，匯出只看有 ok 的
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
  const eat = () => document.querySelector('nav [data-go=now]').click();
  google.onclick = async () => {
    try {
      localStorage.setItem(OK, 1);
      if (user) { draw(); sync(); return eat(); }
      note = '登入中，等一下。'; draw();
      await A.signInWithPopup(auth, new A.GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' }));
    } catch (e) {
      note = /network/.test(e.code) ? '現在連不上網，等一下再試。' : '登入沒完成，再按一次。「金鑰」過不去，就選「試試其他方法」改用密碼。還是不行，用 Chrome 或 Safari 打開這個網址。';
      draw();
    }
  };
  leave.onclick = async () => { // 不同意：雲端那份刪掉再登出，這支手機裡的還在
    try { await F.deleteDoc(F.doc(store, 'users', user.uid)); localStorage.removeItem(LINK); await A.signOut(auth); }
    catch { note = '現在連不上網，等一下再試。'; draw(); }
  };
  async function logout() {
    if (!await sync()) { note = '還有紀錄沒存到雲端，連上網再登出。'; return draw(); }
    await A.signOut(auth);
    localStorage.removeItem(KEY); localStorage.removeItem(LINK); dispatchEvent(new Event('niuma:cloud'));
  }

  // ---- 畫面：登入畫面，和設定頁最上面那張卡 ----
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  function draw() {
    const ask = user && !localStorage.getItem(OK); // 舊版登入過的，那時候沒寫清楚會存什麼，補問一次
    google.firstChild.data = ask ? '同意，開飯' : '用 Google 帳號登入';
    google.lastChild.textContent = ask ? '你已經登入了，按下去就是同意' : '按下去就是同意上面這樣收集';
    tip.textContent = note || (ask ? '' : TIP); leave.hidden = !ask; card.hidden = !user;
    if (user) card.replaceChildren(
      el('h2', { textContent: '已登入' }),
      el('p', { textContent: `${user.email}${saved ? `，${saved} 已存到雲端` : ''}` }),
      el('p', { textContent: note }),
      el('button', { className: 'sub', textContent: '登出', onclick: logout }),
      el('p', { className: 'fine', textContent: '登出會清空這支手機，紀錄都在雲端，登入就回來。做這個 app 的人看得到你吃了什麼、換掉哪些，不想給看就先按「全部清掉」再登出。' }),
    );
  }

  A.onAuthStateChanged(auth, async (u) => {
    user = u; saved = ''; if (!u) note = '';
    const link = JSON.parse(localStorage.getItem(LINK));
    if (u && link && link.uid !== u.uid) { localStorage.removeItem(KEY); localStorage.removeItem(LINK); dispatchEvent(new Event('niuma:cloud')); } // 換了帳號，前一個人的紀錄不帶過來
    google.disabled = false; draw();
    if (!u) return dispatchEvent(new Event('niuma:hello')); // 沒登入，就只看得到登入畫面
    await sync();
    if (!hello.hidden && localStorage.getItem(OK)) eat(); // 登入好了，開飯
  });
  addEventListener('niuma:save', sync);
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
}
