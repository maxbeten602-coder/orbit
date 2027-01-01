const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();
tg.setHeaderColor('secondary_bg_color');
tg.setBackgroundColor('bg_color');

// ===== API =====
// В продакшене замени на свой домен бэкенда
const API_BASE = window.location.origin.includes('localhost') || window.location.protocol === 'file:'
  ? 'http://localhost:8080'
  : window.location.origin; // если раздаёшь через тот же сервер

let countries = {};
let currentCountry = null;
let userId = tg.initDataUnsafe?.user?.id || 0;

// ===== Утилиты =====
function show(id) {
  ['loading', 'countries', 'detail', 'success', 'orders'].forEach(el => {
    document.getElementById(el)?.classList.add('hidden');
  });
  document.getElementById(id)?.classList.remove('hidden');
}

function setActiveNav(page) {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });
}

// ===== Загрузка стран =====
async function loadCountries() {
  show('loading');
  try {
    const res = await fetch(`${API_BASE}/api/countries`);
    if (!res.ok) throw new Error('Ошибка загрузки');
    countries = await res.json();
    renderCountries();
    show('countries');
  } catch (e) {
    console.error(e);
    // Фоллбек — показываем демо-данные если бэкенд ещё не поднят
    countries = {
      AR: {
        name: 'Аргентина',
        flag: '🇦🇷',
        code: '+54',
        price_stars: 139,
        has_spamblock: false,
        available: 5,
        description: 'Желательно заходить с VPN/Proxy той страны, которую покупаете',
        duration_days: 1
      }
    };
    renderCountries();
    show('countries');
    tg.showAlert('Бэкенд не доступен. Показаны демо-данные.\nПодними сервер (backend).');
  }
}

function renderCountries() {
  const container = document.getElementById('countries');
  container.innerHTML = '';

  const list = Object.entries(countries);
  if (list.length === 0) {
    container.innerHTML = '<p class="center" style="color:var(--hint)">Пока нет доступных стран</p>';
    return;
  }

  list.forEach(([code, info]) => {
    const card = document.createElement('div');
    card.className = 'country-card';
    card.onclick = () => openDetail(code);

    const statusBadge = info.has_spamblock
      ? '<span class="badge warn">С СП</span>'
      : '<span class="badge ok">Без СП</span>';

    card.innerHTML = `
      <div class="flag">${info.flag}</div>
      <div class="info">
        <div class="name">${info.name}</div>
        <div class="code">${info.code}</div>
        ${statusBadge}
      </div>
      <div class="right">
        <div class="price">${info.price_stars}⭐</div>
        <div class="avail">${info.available > 0 ? info.available + ' шт' : 'Нет'}</div>
      </div>
    `;
    container.appendChild(card);
  });
}

function openDetail(code) {
  currentCountry = code;
  const info = countries[code];
  if (!info) return;

  document.getElementById('dFlag').textContent = info.flag;
  document.getElementById('dName').textContent = `${info.name} [${info.code}]`;
  document.getElementById('dMeta').innerHTML = `
    <span>💰 ${info.price_stars}⭐</span>
    <span>📦 ${info.available} шт</span>
    <span>${info.has_spamblock ? '⚠️ С СП' : '✅ Без СП'}</span>
    <span>⏱ ${info.duration_days || 1} дн</span>
  `;
  document.getElementById('dDesc').textContent = info.description || '';

  const btn = document.getElementById('buyBtn');
  if (info.available > 0) {
    btn.disabled = false;
    btn.textContent = `Купить за ${info.price_stars}⭐`;
  } else {
    btn.disabled = true;
    btn.textContent = 'Нет в наличии';
  }

  show('detail');
}

// ===== Покупка =====
document.getElementById('buyBtn').onclick = async () => {
  if (!currentCountry) return;
  const info = countries[currentCountry];
  if (!info || info.available <= 0) return;

  const btn = document.getElementById('buyBtn');
  btn.disabled = true;
  btn.textContent = 'Создаём счёт...';

  try {
    // Запрашиваем у бэкенда создание инвойса / ссылку на оплату
    const res = await fetch(`${API_BASE}/api/create_invoice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        country: currentCountry,
        user_id: userId,
        init_data: tg.initData // для проверки на бэкенде
      })
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Ошибка создания счёта');
    }

    // Если бэкенд вернул invoice_link — открываем
    if (data.invoice_link) {
      tg.openInvoice(data.invoice_link, (status) => {
        if (status === 'paid') {
          show('success');
          document.getElementById('successText').textContent =
            `Заказ #${data.order_id || ''} создан. Админ скоро выдаст номер и код.`;
        } else if (status === 'failed') {
          tg.showAlert('Оплата не прошла');
          btn.disabled = false;
          btn.textContent = `Купить за ${info.price_stars}⭐`;
        } else {
          // cancelled
          btn.disabled = false;
          btn.textContent = `Купить за ${info.price_stars}⭐`;
        }
      });
    } else if (data.ok) {
      // Альтернативный путь — бот сам пришлёт инвойс
      show('success');
      document.getElementById('successText').textContent =
        'Счёт отправлен в чат с ботом. Оплатите его там.';
      tg.close(); // закрываем мини-апп, чтобы пользователь увидел инвойс
    } else {
      throw new Error('Неожиданный ответ сервера');
    }
  } catch (e) {
    console.error(e);
    tg.showAlert('Ошибка: ' + e.message);
    btn.disabled = false;
    btn.textContent = `Купить за ${info.price_stars}⭐`;
  }
};

// ===== Заказы =====
async function loadOrders() {
  show('loading');
  try {
    const res = await fetch(`${API_BASE}/api/orders?user_id=${userId}`);
    const list = await res.json();
    renderOrders(list);
    show('orders');
  } catch (e) {
    document.getElementById('ordersList').innerHTML =
      '<p style="color:var(--hint);text-align:center">Не удалось загрузить заказы</p>';
    show('orders');
  }
}

function renderOrders(list) {
  const container = document.getElementById('ordersList');
  if (!list || list.length === 0) {
    container.innerHTML = '<p style="color:var(--hint);text-align:center;margin-top:40px">У вас пока нет заказов</p>';
    return;
  }

  container.innerHTML = list.map(o => {
    const statusClass = o.status === 'completed' ? 'done' : o.status === 'cancelled' ? 'cancelled' : 'waiting';
    const statusText = o.status === 'completed' ? 'Выдан' : o.status === 'cancelled' ? 'Отменён' : 'Ожидание кода';
    const country = countries[o.country] || {};

    return `
      <div class="order-card">
        <div class="top">
          <strong>#${o.id} ${country.flag || ''} ${country.name || o.country}</strong>
          <span class="status ${statusClass}">${statusText}</span>
        </div>
        ${o.phone ? `<div class="label">Номер</div><div class="phone">${o.phone}</div>` : ''}
        ${o.code ? `<div class="label">Код</div><div class="code">${o.code}</div>` : '<div class="label">Код ещё не выдан</div>'}
      </div>
    `;
  }).join('');
}

// ===== Навигация =====
document.getElementById('backBtn').onclick = () => {
  show('countries');
  setActiveNav('shop');
};

document.getElementById('ordersBackBtn').onclick = () => {
  show('countries');
  setActiveNav('shop');
};

document.getElementById('toOrdersBtn').onclick = () => {
  loadOrders();
  setActiveNav('orders');
};

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.onclick = () => {
    const page = btn.dataset.page;
    setActiveNav(page);
    if (page === 'shop') {
      show('countries');
    } else {
      loadOrders();
    }
  };
});

// ===== Старт =====
loadCountries();
