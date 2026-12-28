const $ = s => document.querySelector(s);
const tg = window.Telegram?.WebApp; tg?.ready(); tg?.expand();
const nft = (slug, n, name, price) => ({ name, price, img: `https://nft.fragment.com/gift/${slug}-${n}.medium.jpg` });
const NFT = [
  nft('gingercookie', 1, 'Ginger Cookie', 120), nft('jinglebells', 1, 'Jingle Bells', 180),
  nft('santahat', 1, 'Santa Hat', 260), nft('snowglobe', 1, 'Snow Globe', 320),
  nft('toybear', 1, 'Toy Bear', 900), nft('signetring', 1, 'Signet Ring', 1400),
  nft('swisswatch', 1, 'Swiss Watch', 2500), nft('preciouspeach', 1, 'Precious Peach', 9000),
  nft('durovscap', 1, "Durov's Cap", 20000), nft('plushpepe', 1, 'Plush Pepe', 50000)
];
let gifts = [];
let st = { bal: 1000, inv: [], opened: 0, day: '' };
try { Object.assign(st, JSON.parse(localStorage.getItem('rubup') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('rubup', JSON.stringify(st)); } catch {} $('#bal').textContent = `❄ ${st.bal}`; };
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const buzz = () => tg?.HapticFeedback?.impactOccurred('medium');
const card = (i, extra = '') => `<div class="tile"><img src="${i.img}" alt="" onerror="this.outerHTML='<div class=ph>🎁</div>'">${i.name}<small>❄ ${i.price}</small>${extra}</div>`;

const CASES = () => [
  { name: 'Подарки', price: 50, items: gifts.length ? gifts : NFT.slice(0, 4) },
  { name: 'Зимний', price: 250, items: NFT.slice(0, 5) },
  { name: 'NFT', price: 700, items: NFT.slice(2, 8) },
  { name: 'Легенда', price: 2000, items: NFT.slice(4) }
];
// чем дороже предмет, тем реже выпадает
const weights = items => { const w = items.map(i => 1 / i.price ** 1.3), s = w.reduce((a, b) => a + b); return w.map(x => x / s); };
function roll(items) { let r = rand(); const w = weights(items); return items.find((_, k) => (r -= w[k]) <= 0) || items[0]; }

const modal = $('#modal');
let busy = false;
modal.addEventListener('cancel', e => busy && e.preventDefault());
function openCase(c) {
  const w = weights(c.items);
  modal.innerHTML = `<h3>${c.name}</h3><div class="reel"><div class="strip">${c.items.map(i => card(i)).join('')}</div></div>
    <button class="btn" id="go">Открыть за ❄ ${c.price}</button><button class="btn alt" id="close">Закрыть</button>
    <h3>Шансы</h3><div class="grid">${c.items.map((i, k) => card(i, `<small>${(w[k] * 100).toFixed(2)}%</small>`)).join('')}</div>`;
  modal.showModal();
  $('#close').onclick = () => modal.close();
  $('#go').onclick = () => {
    if (st.bal < c.price) return ($('#go').textContent = 'Не хватает снежинок');
    const win = roll(c.items);
    st.bal -= c.price; st.opened++; st.inv.unshift(win); save();   // приз сохраняется сразу
    busy = true; $('#go').disabled = $('#close').disabled = true;
    const list = Array.from({ length: 40 }, (_, k) => k === 34 ? win : c.items[Math.floor(rand() * c.items.length)]);
    const strip = $('.strip');
    strip.innerHTML = list.map(i => card(i)).join('');
    const x = 34 * 112 + 52 - $('.reel').offsetWidth / 2;
    strip.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-x}px)` }], { duration: 4500, easing: 'cubic-bezier(.1,.7,.1,1)', fill: 'forwards' }).onfinish = () => {
      busy = false; buzz(); $('#go').disabled = $('#close').disabled = false;
      $('#go').textContent = `Выпало: ${win.name}. Ещё раз за ❄ ${c.price}`;
    };
  };
}

let crash;
const PAGES = {
  cases() {
    $('#view').innerHTML = `<div class="grid">${CASES().map((c, k) => `<button class="tile" data-case="${k}">
      <img src="${c.items.at(-1).img}" alt="" onerror="this.outerHTML='<div class=ph>🎁</div>'">${c.name}<small>❄ ${c.price}</small></button>`).join('')}</div>`;
    document.querySelectorAll('[data-case]').forEach(b => b.onclick = () => openCase(CASES()[b.dataset.case]));
  },
  games() {
    $('#view').innerHTML = `<input id="bet" type="number" value="50" min="1">
      <div class="panel"><h3>Монетка ×1.9</h3><div class="big" id="coin">❄</div><button class="btn" id="flip">Бросить на снежинку</button></div>
      <div class="panel"><h3>Ракета</h3><div class="big" id="mult">×1.00</div><button class="btn" id="fly">Старт</button></div>`;
    const bet = () => { const v = Math.floor(+$('#bet').value); if (!(v > 0 && v <= st.bal)) return 0; st.bal -= v; save(); return v; };
    $('#flip').onclick = () => {
      const v = bet(); if (!v) return;
      const won = rand() < 0.5;
      if (won) st.bal += Math.floor(v * 1.9);
      $('#coin').animate([{ rotate: 'y 0deg' }, { rotate: 'y 1440deg' }], 700).onfinish = () => { save(); buzz(); };
      $('#coin').textContent = won ? '❄' : '✖';
    };
    $('#fly').onclick = () => {
      const btn = $('#fly'), out = $('#mult');
      if (crash) { st.bal += Math.floor(crash.v * crash.x); clearInterval(crash.t); crash = null; save(); buzz(); btn.textContent = 'Старт'; return; }
      const v = bet(); if (!v) return;
      const end = Math.max(1, 0.95 / (1 - rand()));
      crash = { v, x: 1 };
      btn.textContent = 'Забрать';
      crash.t = setInterval(() => {
        crash.x *= 1.012;
        if (crash.x >= end) { clearInterval(crash.t); crash = null; out.textContent = `💥 ×${end.toFixed(2)}`; btn.textContent = 'Старт'; return; }
        out.textContent = `×${crash.x.toFixed(2)}`;
      }, 80);
    };
  },
  profile() {
    const u = tg?.initDataUnsafe?.user;
    const today = new Date().toDateString();
    $('#view').innerHTML = `<div class="panel"><h2 id="uname"></h2><p>Открыто кейсов: ${st.opened} · предметов: ${st.inv.length}</p>
      <button class="btn" id="daily" ${st.day === today ? 'disabled' : ''}>Ежедневный бонус ❄ 500</button></div>
      <h3>Инвентарь</h3><div class="grid">${st.inv.map((i, k) => card(i, `<button class="btn alt" data-sell="${k}">Продать</button>`)).join('') || '<p>Пусто. Откройте первый кейс.</p>'}</div>`;
    $('#uname').textContent = u?.first_name || 'Игрок';
    $('#daily').onclick = () => { st.day = today; st.bal += 500; save(); PAGES.profile(); };
    document.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => { const [i] = st.inv.splice(b.dataset.sell, 1); st.bal += i.price; save(); PAGES.profile(); });
  }
};

const TABS = Object.keys(PAGES);
function go(tab) {
  if (crash) { clearInterval(crash.t); crash = null; }
  PAGES[tab]();
  const v = $('#view'); v.className = ''; void v.offsetWidth; v.className = 'in';
  $('#bubble').style.transform = `translateX(${TABS.indexOf(tab) * 100}%)`;
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
}
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
save(); go('cases');
fetch('gifts.json').then(r => r.json()).then(g => { gifts = g.sort((a, b) => a.price - b.price); if ($('[data-case]')) go('cases'); }).catch(() => {});
