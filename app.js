(function () {
  const tg = window.Telegram.WebApp;
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor("#050a14");
    tg.setBackgroundColor("#050a14");
  } catch (_) {}

  const SHOP = window.SHOP || { countries: {}, adminIds: [], promos: {} };
  const BOT_USERNAME = "qm_shop888_bot";
  const user = tg.initDataUnsafe?.user || null;
  const userId = user?.id || 0;
  const isAdmin = (SHOP.adminIds || []).includes(userId);

  let currentCountry = null;
  let balance = 0;

  function $(id) { return document.getElementById(id); }
  function show(el) { el && el.classList.remove("hidden"); }
  function hide(el) { el && el.classList.add("hidden"); }

  function toast(msg) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    show(t);
    setTimeout(() => hide(t), 2500);
  }

  function setBalance(v) {
    balance = Math.max(0, parseInt(v, 10) || 0);
    const el = $("balanceVal");
    if (el) el.textContent = balance;
    try {
      tg.CloudStorage?.setItem("qm_balance", String(balance));
    } catch (_) {}
  }

  // 1) баланс из URL ?bal=123 (бот передаёт при открытии)
  try {
    const params = new URLSearchParams(window.location.search || "");
    const balUrl = params.get("bal");
    if (balUrl !== null && balUrl !== "") {
      setBalance(balUrl);
    }
  } catch (_) {}

  // 2) баланс из start_param (startapp=bal_123)
  try {
    const sp = tg.initDataUnsafe?.start_param || "";
    if (sp.startsWith("bal_")) {
      setBalance(sp.slice(4));
    }
  } catch (_) {}

  // 3) кэш CloudStorage
  try {
    tg.CloudStorage?.getItem("qm_balance", (err, val) => {
      if (!err && val && balance === 0) setBalance(val);
    });
  } catch (_) {}

  // 4) актуальные цены и наличие из ссылки бота: c=AR.139.5-BR.149.3
  const stock = new URLSearchParams(window.location.search).get("c");
  if (stock) {
    const fresh = {};
    stock.split("-").forEach((item) => {
      const [code, price, available] = item.split(".");
      const info = (SHOP.countries || {})[code];
      if (info) fresh[code] = Object.assign(info, { price_stars: +price, available: +available });
    });
    SHOP.countries = fresh;
  }

  if (isAdmin) show($("adminTab"));

  // TABS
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
      if (name === "admin") {
        const box = $("adminContent");
        if (box) box.textContent = "Выбери раздел";
      }
    });
  });

  // COUNTRIES
  function renderCountries() {
    const list = $("countriesList");
    if (!list) return;
    list.innerHTML = "";
    const entries = Object.entries(SHOP.countries || {});
    if (!entries.length) {
      list.innerHTML = '<div class="empty"><p>Каталог пуст</p></div>';
      return;
    }
    entries.forEach(([code, info]) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "sim" + (info.available > 0 ? "" : " sold");
      card.onclick = () => openDetail(code);
      const spOk = !info.has_spamblock;
      card.innerHTML =
        '<span class="sim-top"><span class="sim-country">' + info.flag + ' ' + info.name + '</span>' +
          '<span class="sim-chip" aria-hidden="true"></span></span>' +
        '<span class="sim-number">' + info.code + ' <i>••• ••• ••</i></span>' +
        '<span class="sim-bottom">' +
          '<span class="badge ' + (spOk ? "ok" : "warn") + '">' + (spOk ? "Без спамблока" : "Со спамблоком") + '</span>' +
          '<span class="stock">' + (info.available > 0 ? "в наличии " + info.available : "нет в наличии") + '</span>' +
          '<span class="price">' + info.price_stars + ' ★</span>' +
        '</span>';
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
    $("dAvail").textContent = String(info.available);
    $("dSp").textContent = info.has_spamblock ? "С СП" : "Без СП";
    $("dSp").style.color = info.has_spamblock ? "#ff7a8a" : "#4be3a4";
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

  // BUY — через deep link в бота (надёжнее sendData)
  $("buyBtn").onclick = () => {
    if (!currentCountry) return;
    const info = SHOP.countries[currentCountry];
    if (!info || info.available <= 0) return;

    toast("Счёт откроется в чате с ботом");
    const link = "https://t.me/" + BOT_USERNAME + "?start=buy_" + currentCountry;
    try {
      tg.openTelegramLink(link);
    } catch (_) {
      window.location.href = link;
    }
  };

  // TOPUP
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
    toast("Счёт на пополнение в чате с ботом");

    let start = "topup_" + amount;
    if (promo) start += "_" + promo;

    const link = "https://t.me/" + BOT_USERNAME + "?start=" + start;
    try {
      tg.openTelegramLink(link);
    } catch (_) {
      window.location.href = link;
    }
  };

  function renderOrders() {
    const list = $("ordersList");
    const empty = $("ordersEmpty");
    if (!list) return;
    list.innerHTML =
      '<div class="order" style="text-align:center;padding:20px">' +
      '<p style="color:#8b93a7;font-size:13px;line-height:1.5">' +
      "История и коды приходят <b>в чат с ботом</b> после оплаты." +
      "</p></div>";
    if (empty) hide(empty);
  }

  document.querySelectorAll(".admin-card").forEach((btn) => {
    btn.onclick = () => {
      const type = btn.dataset.admin;
      const box = $("adminContent");
      if (!box) return;
      if (type === "countries") {
        let html = "<b>Страны</b><br><br>";
        Object.entries(SHOP.countries || {}).forEach(([c, i]) => {
          html += i.flag + " " + i.name + " — " + i.price_stars + "⭐ · " + i.available + " шт<br>";
        });
        html += '<br><span style="color:#5c657a">Цены и наличие меняй в боте</span>';
        box.innerHTML = html;
      } else if (type === "orders") {
        box.innerHTML = "<b>Заказы</b><br><br><span style=\"color:#5c657a\">Выдача кодов — в боте → Админ → Заказы</span>";
      } else if (type === "stats") {
        box.innerHTML = "<b>Статистика</b><br><br><span style=\"color:#5c657a\">Смотри в боте</span>";
      } else if (type === "promo") {
        let html = "<b>Промокоды</b><br><br>";
        Object.entries(SHOP.promos || {}).forEach(([k, v]) => {
          html += "<code>" + k + "</code> — " + (v.desc || v.type) + "<br>";
        });
        box.innerHTML = html || "Нет промокодов";
      }
    };
  });

  renderCountries();
})();
