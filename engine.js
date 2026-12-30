// 牛馬飲食的推薦引擎。手機 app 和 2,300 萬人模擬用的是同一份，改這裡兩邊一起變。
(function (root) {
  'use strict';

  // 特徵代號
  const FEAT = {
    r: '飯', n: '麵', s: '熱湯', g: '鍋物', f: '炸烤', l: '清爽', h: '重口味', x: '辣',
    b: '牛肉', p: '豬肉', c: '雞鴨鵝', o: '海鮮', v: '蛋奶素可', j: '日式', w: '西式', k: '異國', t: '台式小吃', z: '超商或在家',
    e: '要等', d: '偏貴',
  };
  const KEYS = Object.keys(FEAT), F = KEYS.length;

  // 餐點, 大約價格, 麻煩度(1 買了就走 2 要等一下 3 要專程去), 開店時, 關店時(超過 24 是過午夜), 特徵, 常見程度 0~3, 多人才適合
  // 價格和營業時間是常見值，不是店家資料
  const RAW = `
滷肉飯配小菜,90,1,10,21,rpth,3
雞腿便當,130,1,10.5,20,rcf,3
排骨便當,110,1,10.5,20,rpf,3
自助餐,110,1,10.5,19.5,rl,3
素食自助餐,100,1,10.5,19,rlv,1
燒臘飯,120,1,10.5,20,rpc,2
雞肉飯,80,1,10,20.5,rct,2
炒飯,90,1,11,21,rph,2
烤肉飯,110,1,10.5,20.5,rpfh,1
咖哩飯,150,2,11,21,rjph,2
親子丼,150,2,11,21,rjc,1
牛丼,130,1,10,23,rjb,2
豬排定食,230,2,11,21,rjpfh,1
烤魚定食,230,2,11,21,rjol,1
壽司,180,1,10.5,21.5,rjol,2
海鮮丼,280,2,11,21,rjol,1
平價鐵板燒,220,2,11,21,rfh,2
石鍋拌飯,160,2,11,21,rkp,1
打拋豬飯,140,2,11,21,rkpxh,1
海南雞飯,140,2,11,20.5,rkcl,1
蛋包飯,140,2,11,21,rj,1
焗烤飯,170,2,11,21,rwch,1
廣東粥,90,1,16,25,rslp,1
虱目魚粥,120,1,6,20,rslot,1
米糕配四神湯,90,1,9,21,rstp,1
沙茶羊肉燴飯,110,1,11,21,rtho,1
牛肉湯配肉燥飯,180,1,5,25,rsblp,1
健康餐盒,150,1,10.5,20,rlc,2
牛肉麵,180,2,11,21,nsbh,3
乾麵配貢丸湯,85,1,10.5,20.5,nspt,2
餛飩麵,90,1,10.5,21,nsptl,2
炸醬麵,90,1,11,20.5,nph,1
拉麵,250,2,11,21.5,nsjph,3
烏龍麵,140,1,11,21,nsjl,1
鍋燒意麵,110,1,11,20.5,nsotp,2
義大利麵,200,2,11,21,nwv,2
越南牛肉河粉,130,1,10.5,20.5,nskbl,2
米粉湯配黑白切,110,1,10,20,nstpl,1
大腸麵線,75,1,10,21,nstp,1
當歸鴨麵線,110,1,11,23,nsct,1
擔仔麵,80,1,10,22,nstpo,1
土魠魚羹麵,100,1,10,21,nsotf,1
鵝肉配油麵,170,1,10.5,21,nsct,1
泰式炒河粉,140,2,11,21,nkoh,1
麻辣燙,170,2,11,22,nsxhb,1
素食麵,80,1,10.5,19.5,nsvl,1
早餐店鐵板麵,75,1,5.5,11.5,nph,1
個人小火鍋,280,2,11,22.5,gs,3
素食鍋,220,2,11,20.5,gsvl,1
韓式豆腐鍋,180,2,11,21,gskxpo,1
麻辣鍋,500,3,11,26,gsxhb,2,1
薑母鴨,400,3,16,25,gsch,1,1
羊肉爐,400,3,16,24.5,gsh,1,1
壽喜燒,500,3,11,22,gsjb,1,1
麻油雞,160,1,16,24,sch,1
藥燉排骨,110,1,16,24.5,stp,1
水餃配酸辣湯,110,1,10.5,20.5,spt,3
鍋貼配豆漿,95,1,10,21.5,pft,2
肉圓配貢丸湯,85,1,10.5,20,spt,1
碗粿配魚丸湯,80,1,7,19.5,spot,1
刈包配四神湯,110,1,10,21,spt,1
潤餅,70,1,9,19,lpt,1
鹽酥雞,130,1,16.5,25,cfht,3
鹹水雞,130,1,16,24,clt,2
滷味,130,1,16.5,24.5,ht,2
東山鴨頭,130,1,16,24,cfht,1
蚵仔煎,90,2,15,24,oft,1
臭豆腐,75,1,14,24,fht,1
大阪燒,120,1,15,23,ojfhp,1
炸雞,180,1,10,24,cfhw,2
韓式炸雞,220,2,12,22.5,cfhk,1
漢堡套餐,160,1,7,26,cwfh,3
潛艇堡,140,1,8,21.5,wlv,1
披薩,220,2,11,22,whv,2
平價牛排,250,2,11,21.5,bwfh,2
墨西哥捲餅,170,1,11,20.5,kwh,1
印度咖哩配烤餅,250,2,11.5,21,khv,1
港式點心,220,2,11,21.5,kpo,1
沙拉,150,1,10,20.5,lwv,1
居酒屋串燒,400,3,17,26,jfhpc,1
燒肉,600,3,11.5,24,bfhj,2,1
熱炒,350,3,16.5,25,fhtpo,2,1
豆漿店蛋餅,75,1,18,35,tv,1
早餐店漢堡蛋,75,1,5.5,11.5,wp,2
起司蛋吐司,60,1,5.5,11.5,wlv,1
傳統飯糰,50,1,5,11,rtp,1
超商便當,95,1,0,24,rz,2
超商微波義大利麵,85,1,0,24,nwz,1
超商關東煮,80,1,0,24,solz,1
超商地瓜配茶葉蛋,75,1,0,24,lvz,1
泡麵加蛋,45,1,0,24,nsvz,1
冷凍水餃,55,2,0,24,pz,2
番茄蛋麵,50,2,0,24,nslvz,1
蛋炒飯,45,2,0,24,rvz,1
煎魚配燙青菜,100,2,0,24,olz,1
素食便當,95,1,10.5,19.5,rvt,1
素食炒飯,85,1,10.5,20,rvh,1
素水餃配湯,90,1,10.5,20,vts,1
素肉燥飯配燙青菜,75,1,10,20,rvt,1
當歸素麵線,80,1,11,21,nsvt,1
素食滷味,110,1,16,23,vth,1
野菇燉飯,220,2,11,21,rwvh,1
焗烤蔬菜,160,2,11,21,wvh,1
蔬食漢堡,150,1,10,22,wvf,1
豆皮壽司,80,1,9,21,rjlv,1
清粥小菜,130,1,17,27,rltv,1
超商蔬食微波餐,90,1,0,24,rvz,1
蒸蛋配燙青菜,45,2,0,24,lvz,1
陽春麵加滷蛋,60,1,10.5,20.5,nspt,2
小碗滷肉飯加滷蛋,60,1,10,21,rpth,2
麻醬麵,60,1,10.5,20.5,nt,1
肉羹麵,75,1,10,20.5,nspt,1
蔥抓餅加蛋,50,1,14,22,ft,1
水煎包配豆漿,70,1,14.5,20,pt,1
胡椒餅,65,1,13,20.5,pfth,1
大腸包小腸,65,1,16,24,pfth,1
燒餅油條配豆漿,70,1,18,35,ft,1
超商御飯糰配茶葉蛋,55,1,0,24,rz,1`.trim().split('\n').map((x) => x.split(','));
  // 「要等」和「偏貴」從麻煩度、價格自動帶出來，讓引擎學得到誰怕等、誰怕貴
  for (const r of RAW) r[5] += (r[2] > 1 ? 'e' : '') + (r[1] >= 160 ? 'd' : '');

  const N = RAW.length;
  const dishes = RAW.map(([name, price, eff, open, close, feat, pop, many], id) => ({
    id, name, price: +price, eff: +eff, open: open * 60, close: close - open >= 24 ? 2880 : close * 60, feat, pop: +pop, many: !!many,
  }));
  const bitsOf = (letters) => [...letters].reduce((m, k) => m | (1 << KEYS.indexOf(k)), 0);
  const BITS = Int32Array.from(dishes, (d) => bitsOf(d.feat));
  const PRICE = Int32Array.from(dishes, (d) => d.price);
  const EFF = Uint8Array.from(dishes, (d) => d.eff);
  const OPEN = Int32Array.from(dishes, (d) => d.open);
  const CLOSE = Int32Array.from(dishes, (d) => d.close);
  const POP = Float32Array.from(dishes, (d) => d.pop);
  const MANY = Uint8Array.from(dishes, (d) => +d.many);
  const FI = dishes.map((d) => Uint8Array.from(d.feat, (k) => KEYS.indexOf(k)));

  // 忌口：前四項是「不含」，素食是「一定要有素食可」
  const DIET = [['不吃牛', 'b'], ['不吃豬', 'p'], ['不吃海鮮', 'o'], ['不吃辣', 'x'], ['蛋奶素', 'v']];
  const VEG = 1 << 4, vegBit = bitsOf('v'), MEATLESS = Uint8Array.from(dishes, (d) => (/素|蔬/.test(d.name) ? 1 : 0)); // 名字就寫素食的
  const dietBan = Array.from({ length: 16 }, (_, m) => DIET.slice(0, 4).reduce((a, d, k) => (m >> k & 1 ? a | bitsOf(d[1]) : a), 0));
  const allowed = (i, diet) => !(BITS[i] & dietBan[diet & 15]) && (!(diet & VEG) || (BITS[i] & vegBit) !== 0);

  // 到店時至少還要開 20 分鐘
  const isOpen = (i, t) => (t >= OPEN[i] && t + 20 <= CLOSE[i]) || t + 1460 <= CLOSE[i];

  // 想吃的方向
  const WANT = [['都可以', 0], ['熱湯', bitsOf('sg')], ['飯', bitsOf('r')], ['麵', bitsOf('n')], ['清爽', bitsOf('l')], ['重口味', bitsOf('hf')]];
  const CAP = [['80 內', 80], ['120 內', 120], ['200 內', 200], ['不管', 9999]];
  const TIRED = [['累癱', 1], ['還行', 2], ['有力氣', 3]];

  const U = 0.04; // 學習值的單位：存成 -127~127 的整數
  const clamp = (v) => (v > 127 ? 127 : v < -127 ? -127 : v);
  const REST = [9, 8, 6, 4, 2.8, 2.2, 1.8, 1, 0.8, 0.6, 0.6, 0.4, 0.4, 0.2]; // 0、1、2… 天前吃過，扣多少分
  const RATE = { yes: [12, 3], no: [-14, -3], undo: [14, 3], good: [16, 4], bad: [-40, -6] }; // [這道菜, 它的特徵] 各加幾單位

  // 開始一次決定：先把每道菜的分數算好
  // S 是這個人的紀錄：last 哪天吃過、out 哪天換掉過、aff 對每道菜的喜好、taste 對特徵的喜好
  // o 是第幾個人；c 是現在的狀況；sc 是分數暫存
  function begin(S, o, c, sc) {
    const a = o * N, b = o * F, f = c.f, late = c.t >= 1260 || c.t < 300 ? 3 : 1; // 晚上 9 點到清晨 5 點，更少推要開火、要等的
    for (let i = 0; i < N; i++) {
      if ((f.diet && !allowed(i, c.diet)) || (f.hours && !isOpen(i, c.t))) { sc[i] = -1e9; continue; }
      let v = POP[i] * 0.3 - (EFF[i] - 1) * f.lazy * late + c.rnd() * f.jitter;
      if (f.meat && MEATLESS[i]) v += c.diet & VEG ? 0.6 : -f.meat; // 吃素的先推素食店，沒吃素的少推
      if (f.learn) {
        const fi = FI[i]; let q = 0;
        for (let k = 0; k < fi.length; k++) q += S.taste[b + fi[k]];
        v += (S.aff[a + i] + q) * U;
      }
      if (f.rest) {
        const gap = c.day - S.last[a + i];
        if (gap >= 0 && gap < 14) v -= REST[gap] * f.rest;
      }
      if (f.cool) {
        const gap = c.day - S.out[a + i];
        if (gap >= 0 && gap < f.cool) v -= 3 * (1 - gap / f.cool);
      }
      sc[i] = v;
    }
  }

  // 拿下一道。多人才適合的，預算「不管」才推。條件太嚴找不到時，依序放寬「想吃的方向」「麻煩度」「預算」，忌口和營業時間不放寬
  function next(c, sc) {
    for (let loose = 0; loose < 4; loose++) {
      let best = -1, top = -1e8;
      for (let i = 0; i < N; i++) {
        if (sc[i] <= top || (MANY[i] && c.cap < 9999)) continue;
        if (loose < 3 && PRICE[i] > c.cap) continue;
        if (loose < 2 && EFF[i] > c.eff) continue;
        if (loose < 1 && c.want && !(BITS[i] & c.want)) continue;
        top = sc[i]; best = i;
      }
      if (best >= 0) { c.loose = loose; return best; }
    }
    return -1;
  }

  // 記住這個人的反應：yes 選了、no 換掉、good 好吃、bad 踩雷
  function learn(S, o, i, what) {
    const a = o * N + i, b = o * F, r = RATE[what], fi = FI[i];
    S.aff[a] = clamp(S.aff[a] + r[0]);
    for (let k = 0; k < fi.length; k++) S.taste[b + fi[k]] = clamp(S.taste[b + fi[k]] + r[1]);
  }

  // 回頭選了剛剛換掉的：把「換掉」這件事收回
  function unskip(S, o, i, c) {
    if (c.f.cool) S.out[o * N + i] = 255;
    if (c.f.learn) learn(S, o, i, 'undo');
  }

  // 換一個：這道今天不再出現，下一道換個方向，跟它越像的扣越多
  function skip(S, o, i, c, sc) {
    sc[i] = -1e9;
    if (c.f.cool) S.out[o * N + i] = c.day;
    if (c.f.turn) for (let k = 0; k < N; k++) for (let same = BITS[k] & BITS[i] & TURN; same; same &= same - 1) sc[k] -= c.f.turn;
    if (c.f.learn) learn(S, o, i, 'no');
  }
  const TURN = bitsOf('rngsfljwkthzed');

  // 免費版只記得最近吃過、換掉的；付費版多了 learn，會記得你的口味，所以換掉的不用歇那麼久
  // rest 吃過的歇多久、cool 換掉的幾天內少推、lazy 少推麻煩的、turn 換一個就換方向、meat 素食店先推給吃素的、少推給沒吃素的、jitter 每天有點變化
  const FREE = { diet: 1, hours: 1, rest: 1.3, cool: 14, lazy: 0.4, turn: 0.35, meat: 2, learn: 0, jitter: 0.6 }, PRO = { ...FREE, cool: 4, learn: 1 };
  const api = { N, F, KEYS, FEAT, dishes, BITS, PRICE, EFF, OPEN, CLOSE, POP, MANY, FI, DIET, VEG, MEATLESS, WANT, CAP, TIRED, FREE, PRO, RATE, REST, bitsOf, allowed, isOpen, begin, next, learn, skip, unskip };
  if (typeof module !== 'undefined') module.exports = api; else root.Niuma = api;
})(typeof self !== 'undefined' ? self : this);
