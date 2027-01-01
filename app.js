(function () {
  const tg = window.Telegram.WebApp;
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#07080c");
  tg.setBackgroundColor("#07080c");

  const SHOP = window.SHOP || { countries: {}, adminIds: [], promos: {} };
  const user = tg.initDataUnsafe?.user || null;
  const userId = user?.id || 0;
  const isAdmin = SHOP.adminIds.includes(userId);

  let currentCountry = null;
  let balance = 0;

  // ===== UI helpers =====
  function $(id) { return document.getElementById(id); }
  function show(el) { el?.classList.remove("hidden"); }
  function hide(el) { el?.classList.add("hidden"); }

  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    show(t);
    setTimeout(() => hide(t), 2200);
  }

  function setBalance(v) {
    balance = v;
    $("balanceVal").textContent = balance + " ⭐";
    try {
      tg.CloudStorage?.setItem("qm_balance", String(balance));
    } catch (_) {}
  }

  // load cached balance
  try {
    tg.CloudStorage?.getItem("qm_balance", (err, val) => {
      if (!err && val) setBalance(parseInt(val, 10) || 0);
    });
  } catch (_) {}

  // ===== ADMIN TAB =====
  if (isAdmin) {
    show($("adminTab"));
  }

  // ===== TABS =====
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const name = tab.dataset.tab;
      ["shop", "orders", "admin"].forEach((p) => {
        const el = $(p);
        if (el) el.classList.toggle("hidden", p !== name);
      });
      if (name === "orders") renderOrders();
      if (name === "admin") renderAdminHome();
    });
  });

  // ===== COUNTRIES =====
  function renderCountries() {
    const list = $("countriesList");
    list.innerHTML = "";
    const entries = Object.entries(SHOP.countries || {});
    if (!entries.length) {
      list.innerHTML = '<div class="empty"><p>Каталог пуст</p></div>';
      return;
    }
    entries.forEach(([code, info]) => {
      const card = document.createElement("div");
      card.className = "card";
      card.onclick = () => openDetail(code);
      const spOk = !info.has_spamblock;
      card.innerHTML = `
        <div class="flag">${info.flag}</div>
        <div class="info">
          <div class="name">${info.name}</div>
          <div class="meta">
            <span>${info.code}</span>
            <span class="badge ${spOk ? "ok" : "warn"}">${spOk ? "Без СП" : "С СП"}</span>
          </div>
        </div>
        <div class="right">
          <div class="price">${info.price_stars}⭐</div>
          <div class="stock ${info.available > 0 ? "" : "out"}">${info.available > 0 ? info.available + " шт" : "Нет"}</div>
        </div>
      `;
      list.appendChild(card);
    });
  }

  function openDetail(code) {
    currentCountry = code;
    const info = SHOP.countries[code];
    if (!info) return;
    $("dFlag").textContent = info.flag;
    $("dName").textContent = info.name;
    $("dCode").textContent = info.code;
    $("dPrice").textContent = info.price_stars + "⭐";
    $("dAvail").textContent = info.available;
    $("dSp").textContent = info.has_spamblock ? "С СП" : "Без СП";
    $("dSp").style.color = info.has_spamblock ? "var(--red)" : "var(--green)";
    $("dDesc").textContent = info.description || "";
    const btn = $("buyBtn");
    if (info.available > 0) {
      btn.disabled = false;
      btn.textContent = "Купить за " + info.price_stars + "⭐";
    } else {
      btn.disabled = true;
      btn.textContent = "Нет в наличии";
    }
    show($("detailModal"));
  }

  $("closeDetail").onclick = () => hide($("detailModal"));
  $("detailModal").addEventListener("click", (e) => {
    if (e.target.id === "detailModal") hide($("detailModal"));
  });

  $("buyBtn").onclick = () => {
    if (!currentCountry) return;
    const info = SHOP.countries[currentCountry];
    if (!info || info.available <= 0) return;
    sendToBot({ action: "buy", country: currentCountry, price: info.price_stars });
    toast("Счёт отправлен в чат");
    setTimeout(() => { try { tg.close(); } catch (_) {} }, 500);
  };

  // ===== TOPUP =====
  $("topupBtn").onclick = () => {
    $("topupAmount").value = "";
    $("promoCode").value = "";
    document.querySelectorAll(".amt-btn").forEach((b) => b.classList.remove("active"));
    show($("topupModal"));
  };
  $("closeTopup").onclick = () => hide($("topupModal"));
  $("topupModal").addEventListener("click", (e) => {
    if (e.target.id === "topupModal") hide($("topupModal"));
  });

  document.querySelectorAll(".amt-btn").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".amt-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $("topupAmount").value = btn.dataset.amt;
    };
  });

  $("confirmTopup").onclick = () => {
    const amount = parseInt($("topupAmount").value, 10);
    if (!amount || amount < 1) {
      toast("Введи сумму");
      return;
    }
    const promo = ($("promoCode").value || "").trim().toUpperCase();
    sendToBot({ action: "topup", amount, promo });
    toast("Открываем оплату...");
    setTimeout(() => { try { tg.close(); } catch (_) {} }, 400);
  };

  // ===== ORDERS =====
  function renderOrders() {
    const list = $("ordersList");
    const empty = $("ordersEmpty");
    list.innerHTML = `
      <div class="order" style="text-align:center;padding:20px">
        <p style="color:var(--muted);font-size:13px;line-height:1.5">
          История и коды приходят <b>в чат с ботом</b> после оплаты.
        </p>
      </div>
    `;
    hide(empty);
  }

  // ===== ADMIN =====
  function renderAdminHome() {
    $("adminContent").innerHTML = '<p style="color:var(--dim)">Выбери раздел выше</p>';
  }

  document.querySelectorAll(".admin-card").forEach((btn) => {
    btn.onclick = () => {
      const type = btn.dataset.admin;
      const box = $("adminContent");
      if (type === "countries") {
        let html = "<b>Страны</b><br><br>";
        Object.entries(SHOP.countries).forEach(([c, i]) => {
          html += `${i.flag} ${i.name} — ${i.price_stars}⭐ · ${i.available} шт<br>`;
        });
        html += '<br><span style="color:var(--dim)">Управление наличием и ценами — в боте</span>';
        box.innerHTML = html;
      } else if (type === "orders") {
        box.innerHTML = '<b>Активные заказы</b><br><br><span style="color:var(--dim)">Список и выдача кодов — в боте (Админ-панель → Активные заказы)</span>';
      } else if (type === "stats") {
        box.innerHTML = '<b>Статистика</b><br><br><span style="color:var(--dim)">Подробная статистика доступна в боте</span>';
      } else if (type === "promo") {
        let html = "<b>Промокоды</b><br><br>";
        Object.entries(SHOP.promos || {}).forEach(([k, v]) => {
          html += `<code>${k}</code> — ${v.desc}<br>`;
        });
        box.innerHTML = html || "Нет промокодов";
      }
    };
  });

  // ===== SEND TO BOT =====
  function sendToBot(payload) {
    payload.user_id = userId;
    const str = JSON.stringify(payload);
    try {
      tg.sendData(str);
    } catch (e) {
      // fallback deep link
      const bot = "qm_shop888_bot";
      if (payload.action === "buy") {
        tg.openTelegramLink(`https://t.me/${bot}?start=buy_${payload.country}`);
      } else if (payload.action === "topup") {
        tg.openTelegramLink(`https://t.me/${bot}?start=topup_${payload.amount}`);
      }
    }
  }

  // ===== START =====
  renderCountries();
})();
