const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();
tg.setHeaderColor('#0a0a0b');
tg.setBackgroundColor('#0a0a0b');
tg.enableClosingConfirmation();

const countries = window.SHOP_DATA?.countries || {};
let currentCountry = null;
const user = tg.initDataUnsafe?.user;
const userId = user?.id || 0;

// ===== INIT =====
if (user) {
  const name = user.username ? '@' + user.username : (user.first_name || 'User');
  document.getElementById('userName').textContent = name;
}

// ===== RENDER =====
function renderCountries() {
  const list = document.getElementById('countriesList');
  list.innerHTML = '';

  const entries = Object.entries(countries);
  if (entries.length === 0) {
    list.innerHTML = '<div class="empty-state"><div class="empty-icon">◌</div><p>Каталог пуст</p></div>';
    return;
  }

  entries.forEach(([code, info]) => {
    const card = document.createElement('div');
    card.className = 'country-card';
    card.onclick = () => openDetail(code);

    const spClass = info.has_spamblock ? 'warn' : 'ok';
    const spText = info.has_spamblock ? 'С СП' : 'Без СП';
    const stockClass = info.available > 0 ? '' : 'out';
    const stockText = info.available > 0 ? `${info.available} шт` : 'Нет';

    card.innerHTML = `
      <div class="flag">${info.flag}</div>
      <div class="info">
        <div class="name">${info.name}</div>
        <div class="meta">
          <span>${info.code}</span>
          <span class="sp-badge ${spClass}">${spText}</span>
        </div>
      </div>
      <div class="right">
        <div class="price">${info.price_stars}⭐</div>
        <div class="stock ${stockClass}">${stockText}</div>
      </div>
    `;
    list.appendChild(card);
  });
}

function openDetail(code) {
  currentCountry = code;
  const info = countries[code];
  if (!info) return;

  document.getElementById('dFlag').textContent = info.flag;
  document.getElementById('dName').textContent = info.name;
  document.getElementById('dCode').textContent = info.code;
  document.getElementById('dPrice').textContent = info.price_stars + '⭐';
  document.getElementById('dAvail').textContent = info.available;
  document.getElementById('dSp').textContent = info.has_spamblock ? 'С СП' : 'Без СП';
  document.getElementById('dSp').style.color = info.has_spamblock ? 'var(--danger)' : 'var(--accent)';
  document.getElementById('dDesc').textContent = info.description || '';

  const btn = document.getElementById('buyBtn');
  const btnText = document.getElementById('buyBtnText');
  if (info.available > 0) {
    btn.disabled = false;
    btnText.textContent = `Купить за ${info.price_stars}⭐`;
  } else {
    btn.disabled = true;
    btnText.textContent = 'Нет в наличии';
  }

  document.getElementById('detailOverlay').classList.remove('hidden');
}

function closeDetail() {
  document.getElementById('detailOverlay').classList.add('hidden');
  currentCountry = null;
}

document.getElementById('closeDetail').onclick = closeDetail;
document.getElementById('detailOverlay').addEventListener('click', (e) => {
  if (e.target.id === 'detailOverlay') closeDetail();
});

// ===== BUY =====
document.getElementById('buyBtn').onclick = () => {
  if (!currentCountry) return;
  const info = countries[currentCountry];
  if (!info || info.available <= 0) return;

  // Отправляем данные боту через WebApp
  const payload = JSON.stringify({
    action: 'buy',
    country: currentCountry,
    price: info.price_stars,
    user_id: userId
  });

  try {
    tg.sendData(payload);
    // После sendData Mini App обычно закрывается
    showToast('Счёт отправлен в чат с ботом');
    setTimeout(() => {
      try { tg.close(); } catch (_) {}
    }, 600);
  } catch (e) {
    // Фоллбек — deep link
    const botUsername = 'qm_shop888_bot'; // ← твой бот
    tg.openTelegramLink(`https://t.me/${botUsername}?start=buy_${currentCountry}`);
  }
};

// ===== TABS =====
document.querySelectorAll('.tab').forEach(tab => {
  tab.onclick = () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const name = tab.dataset.tab;
    document.getElementById('shop').classList.toggle('hidden', name !== 'shop');
    document.getElementById('orders').classList.toggle('hidden', name !== 'orders');
    if (name === 'orders') renderOrders();
  };
});

document.getElementById('goShopBtn')?.addEventListener('click', () => {
  document.querySelector('.tab[data-tab="shop"]').click();
});

// ===== ORDERS (локальные + подсказка) =====
function renderOrders() {
  const list = document.getElementById('ordersList');
  const empty = document.getElementById('ordersEmpty');
  
  // В статическом режиме заказы живут в боте.
  // Показываем подсказку.
  list.innerHTML = `
    <div class="order-card" style="text-align:center;padding:24px;">
      <p style="color:var(--text2);font-size:13px;line-height:1.5;margin-bottom:12px;">
        История заказов и коды приходят <b>в чат с ботом</b>.
      </p>
      <p style="color:var(--text3);font-size:12px;">
        После оплаты бот пришлёт номер и код прямо в личные сообщения.
      </p>
    </div>
  `;
  empty.classList.add('hidden');
}

// ===== TOAST =====
function showToast(text) {
  const el = document.getElementById('toast');
  document.getElementById('toastText').textContent = text;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2500);
}

// ===== START =====
renderCountries();
