(function () {
  const tg = window.Telegram.WebApp;
  tg.ready(); tg.expand();
  try { tg.setHeaderColor("#050a14"); tg.setBackgroundColor("#050a14"); } catch (_) {}

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
  let state = { balance: 0, countries: {}, orders: [] };
  let current = null, busy = false, timer;

  function toast(msg) {
    $("toast").textContent = msg;
    $("toast").classList.remove("hidden");
    clearTimeout(timer);
    timer = setTimeout(() => $("toast").classList.add("hidden"), 2500);
  }

  async function api(path, body) {
    const r = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: { "X-Init-Data": tg.initData, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Ошибка сервера");
    return j;
  }

  async function refresh() {
    state = await api("/api/me");
    render();
  }

  function render() {
    $("balanceVal").textContent = state.balance;
    const list = $("countriesList");
    list.innerHTML = "";
    for (const [code, i] of Object.entries(state.countries)) {
      const card = document.createElement("button");
      card.className = "sim" + (i.available > 0 ? "" : " sold");
      card.onclick = () => openDetail(code);
      card.innerHTML =
        `<span class="sim-top"><span class="sim-country">${esc(i.flag)} ${esc(i.name)}</span><span class="sim-chip"></span></span>` +
        `<span class="sim-number">${esc(i.code)} <i>••• ••• ••</i></span>` +
        `<span class="sim-bottom"><span class="badge ${i.has_spamblock ? "warn" : "ok"}">${i.has_spamblock ? "Со спамблоком" : "Без спамблока"}</span>` +
        `<span>${i.available > 0 ? "в наличии " + i.available : "нет в наличии"}</span><span class="price">${i.price_stars} ★</span></span>`;
      list.appendChild(card);
    }
    const names = { waiting_code: ["wait", "Ожидает код"], completed: ["done", "Выдан"], cancelled: ["cancel", "Отменён"] };
    $("ordersList").innerHTML = state.orders.map((o) => {
      const i = state.countries[o.country] || {};
      const [cls, label] = names[o.status] || ["wait", o.status];
      return `<div class="order"><div class="order-top"><span class="order-id">#${o.id} ${esc(i.flag)} ${esc(i.name || o.country)}</span><span class="status ${cls}">${esc(label)}</span></div>` +
        `<div class="order-row"><span class="l">Номер</span><span class="v">${esc(o.phone || "—")}</span></div>` +
        `<div class="order-row"><span class="l">Код</span><span class="v">${esc(o.code || "—")}</span></div></div>`;
    }).join("");
    $("ordersEmpty").classList.toggle("hidden", state.orders.length > 0);
    if (current) fillButton();
  }

  function fillButton() {
    const i = state.countries[current];
    if (!i) return;
    const lack = i.price_stars - state.balance;
    $("buyBtn").disabled = busy || i.available <= 0;
    $("buyBtn").textContent = i.available <= 0 ? "Нет в наличии"
      : lack > 0 ? `Пополнить на ${lack}★` : `Купить за ${i.price_stars}★`;
  }

  function openDetail(code) {
    current = code;
    const i = state.countries[code];
    $("dFlag").textContent = i.flag;
    $("dName").textContent = i.name;
    $("dCode").textContent = i.code;
    $("dPrice").textContent = i.price_stars + "★";
    $("dAvail").textContent = i.available;
    $("dSp").textContent = i.has_spamblock ? "С СП" : "Без СП";
    $("dDesc").textContent = i.description || "";
    fillButton();
    $("detailModal").classList.remove("hidden");
  }

  // окно оплаты Stars открывается прямо поверх мини-аппа
  async function pay(amount, promo) {
    const before = state.balance;
    const { link, credit } = await api("/api/topup", { amount, promo });
    tg.openInvoice(link, async (status) => {
      if (status !== "paid") return;
      $("topupModal").classList.add("hidden");
      toast("Оплата прошла, зачисляю…");
      for (let n = 0; n < 20; n++) {
        await new Promise((r) => setTimeout(r, 700));
        await refresh().catch(() => {});
        if (state.balance >= before + credit) return toast(`+${credit}★ на балансе`);
      }
      toast("Зачисление задерживается, открой магазин позже");
    });
  }

  async function guard(fn) {
    if (busy) return;
    busy = true;
    try { await fn(); } catch (e) { toast(e.message); }
    busy = false;
    if (current) fillButton();
  }

  $("buyBtn").onclick = () => guard(async () => {
    const i = state.countries[current];
    const lack = i.price_stars - state.balance;
    if (lack > 0) return pay(lack);
    $("buyBtn").disabled = true;
    await api("/api/buy", { code: current });
    $("detailModal").classList.add("hidden");
    await refresh();
    document.querySelector('[data-tab="orders"]').click();
    toast("Заказ оформлен");
  });

  $("topupBtn").onclick = () => {
    $("topupAmount").value = $("promoCode").value = "";
    $("topupModal").classList.remove("hidden");
  };
  document.querySelectorAll(".amt-btn").forEach((b) => (b.onclick = () => {
    document.querySelectorAll(".amt-btn").forEach((x) => x.classList.toggle("active", x === b));
    $("topupAmount").value = b.dataset.amt;
  }));
  $("confirmTopup").onclick = () => guard(async () => {
    const amount = parseInt($("topupAmount").value, 10);
    if (!amount || amount < 1) return toast("Введи сумму");
    await pay(amount, $("promoCode").value);
  });

  for (const [modal, close] of [["detailModal", "closeDetail"], ["topupModal", "closeTopup"]]) {
    $(close).onclick = () => $(modal).classList.add("hidden");
    $(modal).onclick = (e) => { if (e.target.id === modal) $(modal).classList.add("hidden"); };
  }
  document.querySelectorAll(".tab").forEach((tab) => (tab.onclick = () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
    for (const p of ["shop", "orders"]) $(p).classList.toggle("hidden", p !== tab.dataset.tab);
  }));

  refresh().catch((e) => toast(e.message));
  setInterval(() => document.hidden || refresh().catch(() => {}), 5000); // код появится сам
})();
