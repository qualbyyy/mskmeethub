const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const cloud = location.hostname.endsWith(".pages.dev");
const API = local || cloud ? new URL("./api/hub", location.href) : new URL("https://mskmeethub.pages.dev/api/hub");
export const main = document.querySelector("#main");
const miniLoader = document.querySelector("#mini-loader");
let activeRequests = 0;

function updateLoader() {
  if (!miniLoader) return;
  miniLoader.hidden = activeRequests === 0;
  main.setAttribute("aria-busy", String(activeRequests > 0));
}
export const statuses = {
  open: "Запись открыта", search: "Ищем хоста", reschedule: "Переносится", cancelled: "Отменена",
  started: "Началась", past: "Прошла", pending: "На проверке", draft: "Черновик", changes: "Нужны уточнения",
  rejected: "Отклонена", expired: "Дата прошла", planned: "Детали уточняются"
};
export const kinds = { meet: "Встреча", official: "Сходка" };
export const rsvp = { going: "Вы записаны", maybe: "Возможно пойдёте", queue: "Вы в очереди" };
export const backLink = (href, label) => `<a class="back" href="${escape(href)}">${escape(label)}</a>`;
export const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

export function link(url, label, primary = false) {
  try {
    const target = new URL(url, location.href);
    if (url && ["https:", "http:"].includes(target.protocol)) {
      return `<a class="btn${primary ? " primary" : ""}" href="${escape(url)}">${escape(label)}</a>`;
    }
  } catch { /* An unavailable destination has no action. */ }
  return "";
}

export function gmdPostLink(event) {
  return event.status === "past" && Number.isSafeInteger(event.gmdPost) && event.gmdPost > 0
    ? link(`https://t.me/gmdshodki/${event.gmdPost}`, "Посмотреть в ГМД СХОДКИ") : "";
}

export const button = (action, label, variant = "") =>
  `<button type="button" class="btn ${variant === true ? "primary" : escape(variant)}" data-action="${escape(action)}">${escape(label)}</button>`;
export const notice = message => message ? `<p class="notice" role="status">${escape(message)}</p>` : "";
export const formatDate = seconds => new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "long", timeStyle: "short", timeZone: "Europe/Moscow"
}).format(seconds * 1000);
export const infoDate = event => event.dateLabel || (event.starts && event.status !== "reschedule" ? formatDate(event.starts) : "");
export const counts = event => typeof event.going === "number" ? `Пойдут: ${event.going}${event.limit ? ` из ${event.limit}` : ""} · Возможно: ${event.maybe}` : "";
export const title = event => event.title || "Без названия";
export const random = () => crypto.randomUUID().replaceAll("-", "");

const awardNominations = [
  ["Участники", ["Завоз года", "Открытие года", "Камбэк года", "Дуэт года", "Организатор года", "Человек года", "Жир года", "Пидор года"]],
  ["События", ["Сходка года", "Район года", "Провал года", "Событие года"]],
  ["Локальный лор", ["Мем года", "Цитата года"]]
];
const awardTime = `<time datetime="2027-01-02T22:00:00+03:00">2 января в 22:00 МСК</time>`;

export function awardsBanner(href, stage) {
  const label = stage === "closed" ? "Итоги премии" : stage === "open" ? "Голосование открыто" : "Премия сообщества";
  return `<a class="awards-banner" href="${escape(href)}">
    <img src="./assets/spasskaya.svg" width="76" height="76" alt="">
    <div><h2>ХСМ'26</h2><p>${label}</p></div>
    <span class="chevron" aria-hidden="true"></span>
  </a>`;
}

function awardMeetupDetails(name, summary = "Что было на сходке") {
  const meetup = globalThis.MEETUP_DATA?.awardMeetups?.[name];
  if (!meetup?.story) return "";
  return `<details class="award-meetup-details">
    <summary>${escape(summary)}</summary>
    <p>${escape(meetup.story)}</p>
  </details>`;
}

function awardsRankings(root, groups) {
  const nominations = groups.flatMap(group => group.awards);
  if (!nominations.length) return;
  let index = 0;
  const options = groups.flatMap(group => group.awards.map(item => ({
    value: String(index++),
    label: item.title,
    group: group.group
  })));
  root.innerHTML = `<div class="awards-results-head"><div class="awards-nomination">
    <span class="visually-hidden" id="awards-nomination-label">Номинация</span>
    ${customSelect({ id: "awards-nomination", name: "nomination", value: "0", options, labelledBy: "awards-nomination-label" })}
    </div><p class="awards-total" aria-live="polite"></p></div>
    <div class="awards-rankings"></div>`;
  const selector = root.querySelector('input[name="nomination"]');
  const panel = root.querySelector(".awards-rankings");
  const totalLabel = root.querySelector(".awards-total");
  const plural = new Intl.PluralRules("ru-RU");
  const percent = new Intl.NumberFormat("ru-RU", { style: "percent", maximumFractionDigits: 1 });
  const draw = () => {
    const { total, rankings } = nominations[Number(selector.value) || 0];
    const best = rankings[0]?.count || 0;
    const voices = { one: "голос", few: "голоса", many: "голосов", other: "голоса" };
    totalLabel.textContent = total ? `${total} ${voices[plural.select(total)]}` : "Голосов пока нет";
    panel.innerHTML = `<ol>${rankings.map(({ name, count, share, description }, position) => `<li class="award-result${best && count === best ? " award-winner" : ""}"
        style="--award-delay:${Math.min(position, 9) * 55}ms; --award-share:${Math.max(0, Math.min(1, Number(share) || 0)) * 100}%">
        <div class="award-result-label">${description ? `<button type="button" class="award-result-toggle" aria-expanded="false" aria-controls="award-description-${position}">${escape(name)} <span class="chevron" aria-hidden="true"></span></button>` : `<span>${escape(name)}</span>`}<strong>${percent.format(share)}</strong></div>
        <div class="award-track" aria-hidden="true"><i></i></div>
        ${description ? `<div id="award-description-${position}" class="award-result-description" aria-hidden="true"><div><p>${escape(description)}</p></div></div>` : ""}
        ${description ? "" : awardMeetupDetails(name)}
      </li>`).join("")}</ol>`;
  };
  panel.addEventListener("click", event => {
    const toggle = event.target.closest(".award-result-toggle");
    if (!toggle) return;
    const expanded = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.closest(".award-result").querySelector(".award-result-description").setAttribute("aria-hidden", String(!expanded));
  });
  selector.addEventListener("change", draw);
  draw();
}

export function mountAwards(root, { back, getSession, login, group, mini = false, initialMode = "", onLogin, onUnauthorized, authError } = {}) {
  root.innerHTML = `<section class="event-detail awards-screen">
    ${backLink(back, "На главную")}
    <div class="awards-heading">
      <img src="./assets/spasskaya.svg" alt="" width="84" height="84">
      <div><h1 tabindex="-1">ХСМ'26</h1><p>Премия Хаба сходок Москвы</p></div>
    </div>
    <div class="awards-owner-slot" hidden></div>
    <div class="awards-content" aria-busy="true">${notice("Загружаем премию…")}</div>
  </section>`;
  const ownerSlot = root.querySelector(".awards-owner-slot");
  const content = root.querySelector(".awards-content");
  const loginAction = () => login ? `<a class="btn primary" href="${escape(login)}" data-awards-login>Войти через Telegram</a>` : "";
  let closeTimer;
  let closesAt = 0;
  let stage = "";
  let currentData = null;
  let dataSession;
  let loadRevision = 0;
  let mode = ["live", "edit"].includes(initialMode) ? initialMode : "main";
  let editorDirty = false;
  let stopLive = null;

  content.addEventListener("click", event => {
    if (event.target.closest("[data-awards-login]")) onLogin?.();
  });

  const onVisible = () => {
    if (!content.isConnected) {
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(closeTimer);
      stopLive?.();
      stopLive = null;
      return;
    }
    if (!document.hidden && stage === "open" && closesAt && Date.now() / 1000 >= closesAt) {
      void load();
    }
  };
  document.addEventListener("visibilitychange", onVisible);

  function preview(message, action = "", previewGroups = null) {
    const blocks = Array.isArray(previewGroups) && previewGroups.length
      ? previewGroups.map(item => [item.group, item.titles])
      : awardNominations;
    content.innerHTML = `<p class="award-time">Итоги ${awardTime}</p>${notice(message)}${action ? `<div class="actions">${action}</div>` : ""}
      <div class="rules-list">${blocks.map(([category, titles]) => `<section class="rules-block">
      <h2>${escape(category)}</h2><ul>${titles.map(title => `<li>${escape(title)}</li>`).join("")}</ul></section>`).join("")}</div>`;
  }

  function renderOwnerBar(data) {
    const canLive = Boolean(data?.owner && mini);
    const canEdit = Boolean(data?.owner && data.stage !== "closed");
    if (!canLive && !canEdit) {
      ownerSlot.hidden = true;
      ownerSlot.innerHTML = "";
      return;
    }
    if (mode === "live" && !canLive) mode = "main";
    if (mode === "edit" && !canEdit) mode = "main";
    ownerSlot.hidden = false;
    ownerSlot.innerHTML = `<div class="awards-owner-bar" role="tablist" aria-label="Режим владельца">
      <button type="button" role="tab" aria-selected="${mode === "main"}" data-owner-mode="main">${data.stage === "closed" ? "Итоги" : "Голосование"}</button>
      ${canLive ? `<button type="button" role="tab" aria-selected="${mode === "live"}" data-owner-mode="live"><i class="live-dot" aria-hidden="true"></i>Live</button>` : ""}
      ${canEdit ? `<button type="button" role="tab" aria-selected="${mode === "edit"}" data-owner-mode="edit">Редактор</button>` : ""}
    </div>`;
  }

  async function renderActiveMode(voteMessage = "") {
    if (!content.isConnected || !currentData) return;
    stopLive?.();
    stopLive = null;
    editorDirty = false;
    const data = currentData;
    renderOwnerBar(data);
    const heading = root.querySelector(".awards-heading");
    if (data.stage === "closed" && mode === "main") {
      heading.querySelector("h1").textContent = "Итоги ХСМ'26";
      heading.querySelector("p").innerHTML = awardTime;
    } else {
      heading.querySelector("h1").textContent = "ХСМ'26";
      heading.querySelector("p").textContent = "Премия Хаба сходок Москвы";
    }
    if (mode === "live" && data.owner && mini) {
      content.innerHTML = notice("Открываем live-мониторинг…");
      const adminMod = await import("./hub-awards-admin.js?v=20261229-5");
      if (!content.isConnected || mode !== "live") return;
      stopLive = adminMod.mountAwardsLive(content, {
        getSession,
        onUnauthorized: () => {
          onUnauthorized?.();
          preview("Сеанс закончился. Переоткройте мини-апп в Telegram.");
        }
      });
      return;
    }
    if (mode === "edit" && data.owner && data.stage !== "closed") {
      content.innerHTML = notice("Открываем редактор…");
      const adminMod = await import("./hub-awards-admin.js?v=20261229-5");
      if (!content.isConnected || mode !== "edit") return;
      adminMod.mountAwardsEditor(content, data, {
        getSession,
        onDirtyChange: flag => { editorDirty = flag; },
        onSaved: fresh => { currentData = fresh; },
        onUnauthorized: () => {
          onUnauthorized?.();
          preview(login ? "Сеанс закончился. Войдите через Telegram." : "Сеанс закончился. Переоткройте мини-апп в Telegram.", loginAction());
        }
      });
      return;
    }
    if (data.stage === "closed") {
      awardsRankings(content, data.groups);
    } else if (data.stage === "open") {
      if (data.groups) voting(data, voteMessage);
      else preview(login ? "Войдите через Telegram, чтобы проголосовать." : (authError || "Откройте мини-апп из Telegram, чтобы проголосовать."), loginAction(), data.preview);
    } else {
      preview("Готовим список кандидатов.");
    }
  }

  ownerSlot.addEventListener("click", async event => {
    const btn = event.target.closest("[data-owner-mode]");
    if (!btn) return;
    const nextMode = btn.dataset.ownerMode;
    if (nextMode === mode) return;
    if (mode === "edit" && editorDirty) {
      const ok = await dialog(
        "Есть несохранённые правки",
        "<p>Если переключить вкладку сейчас, несохранённые изменения в редакторе потеряются.</p>",
        "Переключить"
      );
      if (!ok) return;
    }
    mode = nextMode;
    void renderActiveMode();
  });

  function voting(data, voteMessage) {
    const ballotSession = dataSession;
    let votes = data.votes || {};
    let fieldSeq = 0;
    content.innerHTML = `<p class="award-time">Итоги ${awardTime}</p>
      <p>Можно выбрать по одному кандидату в каждой номинации и изменить выбор до закрытия.</p>
      <form class="award-vote"><div class="rules-list">
      ${data.groups.map(group => {
        const wide = group.awards.some(item => item.candidates.some(c => c.length > 36) || Object.values(item.descriptions || {}).some(d => d.length > 140));
        return `<section class="rules-block"><h2>${escape(group.group)}</h2>
        <div class="award-fields${wide ? " is-wide" : ""}">${group.awards.filter(item => item.candidates.length).map(item => {
          const descriptions = item.descriptions || {};
          const guide = item.candidates.filter(name => !Object.hasOwn(descriptions, name)).map(name => awardMeetupDetails(name, name)).join("");
          const fieldId = `award-field-${fieldSeq++}`;
          return `<div class="award-field">
            <div class="awards-select">
              <label class="awards-select-label" for="${fieldId}">${escape(item.title)}</label>
              ${customSelect({
                id: fieldId,
                name: item.title,
                value: votes[item.title] || "",
                placeholder: "Пропустить",
                options: [
                  { value: "", label: "Пропустить" },
                  ...item.candidates.map(candidate => ({ value: candidate, label: candidate }))
                ]
              })}
            </div>
            <p class="award-candidate-description" aria-live="polite" hidden></p>
            ${guide ? `<details class="award-meetup-details award-meetup-guide"><summary>Что было на сходках</summary>${guide}</details>` : ""}
          </div>`;
        }).join("")}</div></section>`;
      }).join("")}</div>
      <div class="award-save"><button class="btn primary" type="submit">Сохранить голоса</button><p role="status"></p></div></form>`;
    const form = content.querySelector("form");
    const save = form.querySelector('button[type="submit"]');
    const message = form.querySelector('[role="status"]');
    message.textContent = voteMessage;
    const nominations = new Map(data.groups.flatMap(group => group.awards.map(item => [item.title, item])));
    const inputs = [...form.querySelectorAll('[data-custom-control="select"] input[type="hidden"]')];
    function showDescription(input) {
      const descriptions = nominations.get(input.name)?.descriptions || {};
      const description = Object.hasOwn(descriptions, input.value) ? descriptions[input.value] : "";
      const output = input.closest(".award-field").querySelector(".award-candidate-description");
      output.textContent = description;
      output.hidden = !description;
    }
    for (const input of inputs) {
      showDescription(input);
      input.addEventListener("change", () => {
        showDescription(input);
        const hasChanges = inputs.some(el => (votes[el.name] || "") !== el.value);
        message.textContent = hasChanges ? "Есть несохранённые изменения." : "";
      });
    }
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (save.disabled) return;
      if (getSession() !== ballotSession) {
        void load("Аккаунт изменился. Проверьте, от чьего имени голосуете.", form);
        return;
      }
      const submitted = new FormData(form);
      const changes = Object.fromEntries([...submitted].filter(([title, candidate]) => (votes[title] || "") !== candidate)
        .map(([title, candidate]) => [title, candidate || null]));
      if (!Object.keys(changes).length) {
        message.textContent = Object.keys(votes).length ? "Нет новых изменений." : "Выберите хотя бы одного кандидата.";
        return;
      }
      save.disabled = true;
      message.textContent = "Сохраняем…";
      try {
        const result = await api("awards", { session: ballotSession, data: { changes, ballotVersion: data.ballotVersion } });
        if (!form.isConnected) return;
        if (getSession() !== ballotSession) {
          void load("Аккаунт изменился. Проверьте, от чьего имени голосуете.", form);
          return;
        }
        votes = result.votes;
        if (currentData) currentData = { ...currentData, votes };
        for (const input of inputs) {
          if (input.value === submitted.get(input.name)) setCustomControlValue(input, votes[input.name] || "", { dispatch: false });
          showDescription(input);
        }
        const unsaved = inputs.some(el => (votes[el.name] || "") !== el.value);
        message.textContent = unsaved ? "Часть голосов сохранена. Нажмите ещё раз, чтобы сохранить новые изменения." : "Голоса сохранены.";
      } catch (error) {
        if (!form.isConnected) return;
        if (getSession() !== ballotSession) void load("Аккаунт изменился. Проверьте, от чьего имени голосуете.", form);
        else if (error.status === 409) void load(error.code === "ballot" ? error.message : "", form);
        else if (error.status === 403) preview(error.message, link(group, "Открыть группу", true));
        else if (error.status === 401) {
          onUnauthorized?.();
          preview(login ? "Сеанс закончился. Войдите через Telegram, чтобы сохранить голоса." : "Сеанс закончился. Переоткройте мини-апп в Telegram.", loginAction());
        } else message.textContent = error.message;
      } finally {
        save.disabled = false;
      }
    });
  }

  async function load(voteMessage = "", voteSource = null) {
    if (!content.isConnected) return;
    const revision = ++loadRevision;
    const requestSession = getSession();
    const current = () => revision === loadRevision && content.isConnected && (!voteSource || voteSource.isConnected);
    try {
      const data = await api("awards", { session: requestSession });
      if (!current()) return;
      if (requestSession !== getSession()) {
        void load(voteMessage, voteSource);
        return;
      }
      clearTimeout(closeTimer);
      dataSession = requestSession;
      currentData = data;
      stage = data.stage;
      closesAt = data.closesAt || 0;
      await renderActiveMode(voteMessage);
      if (data.stage === "open") {
        const delay = Math.min(2147483647, Math.max(1000, (data.closesAt - data.now) * 1000 + 150));
        closeTimer = setTimeout(load, delay);
      }
    } catch (error) {
      if (!current()) return;
      if (requestSession !== getSession()) {
        void load(voteMessage, voteSource);
        return;
      }
      ownerSlot.hidden = true;
      ownerSlot.innerHTML = "";
      if (error.status === 403) preview(error.message, link(group, "Открыть группу", true));
      else if (error.status === 401) {
        onUnauthorized?.();
        preview(login ? "Войдите через Telegram, чтобы проголосовать." : "Сеанс закончился. Переоткройте мини-апп в Telegram.", loginAction());
      } else preview(error.message);
    } finally {
      content.removeAttribute("aria-busy");
    }
  }
  void load();
}

export async function api(route, { id, query, data, session, silent = false } = {}) {
  const url = new URL(API);
  url.search = new URLSearchParams({ route, ...(id ? { id } : {}), ...query });
  const headers = new Headers();
  if (session) headers.set("Authorization", `Bearer ${session}`);
  if (data) headers.set("Content-Type", "application/json");
  if (!silent) {
    activeRequests++;
    updateLoader();
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    let response;
    let result;
    try {
      response = await fetch(url, { headers, method: data ? "POST" : "GET", body: data ? JSON.stringify(data) : undefined,
        credentials: "omit", cache: "no-store", signal: controller.signal });
      result = await response.json().catch(() => ({}));
    } catch {
      throw new Error("Не удалось загрузить календарь. Если не открывается, включите VPN и обновите страницу.");
    }
    if (!response.ok) throw Object.assign(new Error(result.error || "Запрос не удалось выполнить."), { status: response.status, code: result.code });
    return result;
  } finally {
    clearTimeout(timer);
    if (!silent) {
      activeRequests--;
      updateLoader();
    }
  }
}

const dayLabel = new Intl.DateTimeFormat("ru-RU", { day: "numeric", timeZone: "Europe/Moscow" });
const monthLabel = new Intl.DateTimeFormat("ru-RU", { month: "short", timeZone: "Europe/Moscow" });
const timeLabel = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });

export function card(event, url, extra = "") {
  const date = event.starts && event.status !== "reschedule" ? new Date(event.starts * 1000) : null;
  const schedule = date && !event.dateLabel ? timeLabel.format(date) : "";
  const context = [schedule, event.place].filter(Boolean);
  const full = event.status === "open" && event.limit && event.going >= event.limit;
  const count = typeof event.going === "number" && (event.going || event.maybe);
  const going = full ? `${event.going} из ${event.limit} мест`
    : event.going ? `Пойдут: ${event.going}${event.limit ? ` из ${event.limit}` : ""}` : "";
  return `<article class="event-row${date ? " has-date" : ""}${url ? " has-link" : ""}">
    ${date ? `<time class="event-day" datetime="${date.toISOString()}" aria-label="${escape(infoDate(event))}">
      <strong>${dayLabel.format(date)}</strong><span>${escape(monthLabel.format(date).replace(/\.$/, ""))}</span>
    </time>` : ""}
    <div class="event-main">
      <p class="event-kind">${escape(kinds[event.kind] || "Встреча")}</p>
      <h3>${url ? `<a href="${escape(url)}">${escape(title(event))}</a>` : escape(title(event))}</h3>
      ${context.length ? `<p class="event-context">${context.map(escape).join(" · ")}</p>` : ""}
    </div>
    <div class="event-state">
      <p class="${full ? "status-full" : ""}">${escape(full ? "Мест нет, есть очередь" : statuses[event.status] || "")}</p>
      ${count ? `<p class="event-count">${going}${event.going && event.maybe ? " · " : ""}${event.maybe ? `Возможно: ${event.maybe}` : ""}</p>` : ""}
    </div>
    ${extra ? `<div class="event-extra">${extra}</div>` : ""}
  </article>`;
}

export function detailInfo(event) {
  const full = event.status === "open" && event.limit && event.going >= event.limit;
  const active = ["open", "search", "reschedule"].includes(event.status);
  const statusText = full ? "Мест нет, есть очередь" : (event.status ? statuses[event.status] : "");
  const dateText = infoDate(event);
  const archiveLink = gmdPostLink(event);
  const specs = [
    ["Хост", event.host],
    ["Соорганизаторы", event.cohosts?.join(", ")],
    ["Возраст", event.age],
    ["Расходы", event.cost],
    ["Условия", event.conditions]
  ].filter(([, value]) => value);
  const pct = event.limit ? Math.min(100, Math.round((event.going || 0) / event.limit * 100)) : 0;
  const hasSummary = dateText || event.place || typeof event.going === "number";
  return `<div class="detail-heading">
    <div class="detail-badges">
      <span class="kind-pill${event.kind === "official" ? " is-official" : ""}">${escape(kinds[event.kind] || "Встреча")}</span>
      ${statusText ? `<span class="status-pill${active ? " is-active" : ""}">${escape(statusText)}</span>` : ""}
    </div>
    <h1>${escape(title(event))}</h1>
  </div>
  ${event.status === "reschedule" ? notice("В прежнюю дату встреча не пройдёт. Участники и очередь сохранятся до новой даты.") : ""}
  ${event.status === "search" ? notice("Встрече нужен новый хост. Запись на паузе, участники сохраняются.") : ""}
  ${hasSummary ? `<div class="mini-summary">
    ${dateText ? `<div class="mini-fact">
      <svg class="fact-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
      <div><p class="aside-label">Когда</p><p class="aside-value">${escape(dateText)}</p>
      ${event.ends && event.status !== "reschedule" ? `<p class="muted compact">До ${escape(formatDate(event.ends))}</p>` : ""}</div>
    </div>` : ""}
    ${event.place ? `<div class="mini-fact">
      <svg class="fact-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
      <div><p class="aside-label">Где</p><p class="aside-value">${escape(event.place)}</p></div>
    </div>` : ""}
    ${typeof event.going === "number" ? `<div class="mini-fact">
      <svg class="fact-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
      <div class="fact-grow"><p class="aside-label">Участники</p><p class="aside-value">${escape(counts(event))}</p>
      ${event.limit ? `<div class="capacity-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>` : ""}</div>
    </div>` : ""}
  </div>` : ""}
  ${event.description ? `<p class="detail-lead details">${escape(event.description)}</p>` : ""}
  ${specs.length ? `<dl class="detail-specs">${specs.map(([label, value]) =>
    `<div><dt>${escape(label)}</dt><dd class="details">${escape(value)}</dd></div>`).join("")}</dl>` : ""}
  ${archiveLink ? `<div class="actions">${archiveLink}</div>` : ""}`;
}

function bindDialogDismiss(node, closeValue) {
  let startedOutside = false;
  const isOutside = event => {
    const rect = node.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  node.addEventListener("pointerdown", event => {
    if (dismissedPopoverDialog === node) {
      dismissedPopoverDialog = null;
      startedOutside = false;
      return;
    }
    if (activePopover && node.contains(activePopover.pop)) {
      startedOutside = false;
      return;
    }
    startedOutside = event.target === node && isOutside(event);
  });
  node.addEventListener("click", event => {
    if (startedOutside && event.target === node && isOutside(event)) node.close(closeValue);
    startedOutside = false;
  });
  node.addEventListener("cancel", event => {
    event.preventDefault();
    if (dismissedPopoverDialog === node || (activePopover && node.contains(activePopover.pop))) {
      dismissedPopoverDialog = null;
      closeCustomPopovers({ focusTrigger: true });
      return;
    }
    node.close(closeValue);
  });
}

export function dialog(heading, content, label) {
  const opener = document.activeElement;
  const node = document.createElement("dialog");
  node.innerHTML = `<form method="dialog" class="stack"><h2>${escape(heading)}</h2>${content}
    <div class="actions"><button class="btn primary" value="yes">${escape(label)}</button><button class="btn" value="no" formnovalidate>Отмена</button></div></form>`;
  bindDialogDismiss(node, "no");
  enhanceCustomControls(node);
  document.body.append(node);
  node.showModal();
  return new Promise(resolve => node.addEventListener("close", () => {
    closeCustomPopovers({ container: node });
    const form = new FormData(node.querySelector("form"));
    resolve(node.returnValue === "yes" ? Object.fromEntries(form) : null);
    node.remove();
    if (opener?.isConnected) opener.focus?.();
  }, { once: true }));
}

export function openBugReport({ session, source = "site" } = {}) {
  const opener = document.activeElement;
  const node = document.createElement("dialog");
  node.innerHTML = `<form class="stack" novalidate>
    <h2>Сообщить об ошибке</h2>
    <p class="muted">Опишите, что не сработало. Сообщение сразу уйдёт организаторам в Telegram.</p>
    <label class="field"><span>Что случилось</span>
      <textarea name="text" required minlength="10" maxlength="1500" placeholder="Например: после клика на дату список не обновился"></textarea>
    </label>
    <label class="field"><span>Контакт для связи (необязательно)</span>
      <input name="contact" maxlength="100" placeholder="@username в Telegram">
    </label>
    <p class="notice" role="status" hidden></p>
    <div class="actions">
      <button type="submit" class="btn primary">Отправить</button>
      <button type="button" class="btn" data-close>Закрыть</button>
    </div>
  </form>`;
  const form = node.querySelector("form");
  const status = node.querySelector(".notice");
  const submit = form.querySelector('[type="submit"]');
  const showStatus = text => {
    status.textContent = text;
    status.hidden = !text;
  };
  bindDialogDismiss(node, "");
  node.addEventListener("click", event => {
    if (event.target.closest("[data-close]")) node.close();
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(form);
    const text = String(data.get("text") || "").trim();
    const contact = String(data.get("contact") || "").trim();
    if (text.length < 10) {
      showStatus("Опишите ошибку чуть подробнее (от 10 символов).");
      form.elements.text.focus();
      return;
    }
    submit.disabled = true;
    showStatus("");
    try {
      await api("bug", {
        session,
        data: {
          text,
          contact,
          page: bugReportPage(source),
          client: `${source === "mini" ? "Мини-апп" : "Сайт"} · ${window.innerWidth}px`
        }
      });
      form.innerHTML = `<h2>Сообщение отправлено</h2>
        <p class="muted">Спасибо! Мы получили отчёт об ошибке и разберёмся.</p>
        <div class="actions"><button type="button" class="btn primary" data-close>Готово</button></div>`;
      form.querySelector("[data-close]")?.focus();
    } catch (error) {
      showStatus(error.message);
      submit.disabled = false;
    }
  });
  document.body.append(node);
  node.showModal();
  node.addEventListener("close", () => {
    node.remove();
    if (opener?.isConnected) opener.focus?.();
  }, { once: true });
}

function bugReportPage(source) {
  const screen = location.hash.slice(1).split("/")[0];
  const screens = ["settings", "events", "mine", "manage", "form", "profile", "event", "invite", "account", "rules", "access", "inbox", "awards"];
  return `${source}:${screens.includes(screen) ? screen : new URLSearchParams(location.search).has("event") ? "event" : "home"}`;
}

export function bindBugReport({ getSession, source = "site" } = {}) {
  document.addEventListener("click", event => {
    const control = event.target.closest('[data-action="bug-report"]');
    if (!control) return;
    openBugReport({ session: getSession?.(), source });
  });
}

export const accessTitle = "Доступ в чат на время поездки";
export const accessIntro = "Если вы не из Москвы и будете в городе проездом, укажите даты поездки. Владелец рассмотрит заявку на доступ в чат.";

export function accessForm(access, { member, loading } = {}) {
  if (!access) return loading ? '<p class="muted" role="status">Проверяем доступ…</p>' : "";
  const { enabled, state, dates, bot, group } = access;
  if (!enabled) return notice("Приём заявок пока закрыт.");
  if (state === "pending") return `<section class="access-panel stack"><h2 tabindex="-1">Заявка на рассмотрении</h2>
    <p>Даты поездки: с ${escape(dates)} включительно.</p>
    <p class="muted">Чтобы получить решение в Telegram, откройте бота и нажмите "Старт".</p>
    <p class="notice" data-access-error role="alert" hidden></p>
    <div class="actions"><button type="button" class="btn" data-access-refresh>Обновить статус</button>${bot ? link(bot, "Открыть бота") : ""}</div></section>`;
  if (["approved", "admitting", "active"].includes(state)) {
    const joined = state === "active";
    return `<section class="access-panel stack"><h2 tabindex="-1">${joined ? "Временный доступ действует" : "Заявка одобрена"}</h2>
      <p>Доступ с ${escape(dates)} включительно, по московскому времени.</p>
      ${joined ? "" : '<p class="muted">Начиная с первого дня откройте группу и подайте заявку на вступление с этого аккаунта.</p>'}
      <div class="actions">${link(group, "Открыть группу", true)}</div></section>`;
  }
  if (member) return notice("Вы уже в группе. Временный доступ вам не нужен.");
  const today = todayMsk();
  return `<form class="access-panel stack" data-access-form novalidate>
    ${state === "declined" ? notice("Владелец отклонил прошлую заявку. Можно выбрать другие даты.") : ""}
    <div class="access-dates">
      <label class="field"><span>Первый день</span>${customDateInput({ name: "first", min: today, required: true })}</label>
      <label class="field"><span>Последний день</span>${customDateInput({ name: "last", min: today, required: true, anchorInput: "first" })}</label>
    </div>
    <p class="muted">Последний день включительно, время московское.</p>
    <p class="notice" data-access-error role="alert" hidden></p>
    <div class="actions"><button type="submit" class="btn primary">Отправить заявку</button></div>
  </form>`;
}

export function bindAccessForm(root, getSession, onSuccess) {
  async function refresh(control, data) {
    if (control.disabled) return;
    const panel = control.closest(".access-panel");
    const errorLine = panel.querySelector("[data-access-error]");
    errorLine.hidden = true;
    control.disabled = true;
    try {
      const result = await api("visit", { session: getSession(), data });
      if (panel.isConnected) {
        onSuccess(result);
        (root.querySelector(".access-panel h2") || root.querySelector(".access-panel .cc-trigger, .access-panel input"))?.focus();
      }
    } catch (error) {
      errorLine.textContent = error.message;
      errorLine.hidden = false;
    } finally {
      control.disabled = false;
    }
  }
  root.addEventListener("change", event => {
    const first = event.target;
    if (first.name === "first" && first.form?.matches("[data-access-form]")) {
      const last = first.form.elements.last;
      if (!last) return;
      const nextMin = first.value || first.min;
      last.min = nextMin;
      if (last.value && nextMin && last.value < nextMin) {
        setCustomControlValue(last, "");
      }
    }
  });
  root.addEventListener("click", event => {
    const control = event.target.closest("[data-access-refresh]");
    if (control) void refresh(control);
  });
  root.addEventListener("submit", event => {
    const form = event.target;
    if (!form.matches("[data-access-form]")) return;
    event.preventDefault();
    const errorLine = form.querySelector("[data-access-error]");
    const check = validateCustomControls(form);
    if (!check.valid) {
      if (errorLine) {
        errorLine.textContent = check.message;
        errorLine.hidden = false;
      }
      return;
    }
    const payload = Object.fromEntries(new FormData(form));
    if (payload.first && payload.last && payload.last < payload.first) {
      if (errorLine) {
        errorLine.textContent = "Последний день не может быть раньше первого.";
        errorLine.hidden = false;
      }
      form.elements.last?.closest("[data-custom-control]")?.querySelector(".cc-trigger")?.focus();
      return;
    }
    void refresh(form.querySelector('[type="submit"]'), payload);
  });
}

export function updateInboxIcon(count, current) {
  const icon = document.querySelector(".nav-inbox");
  if (!icon) return;
  icon.querySelector(".inbox-dot").hidden = !count;
  icon.setAttribute("aria-label", count ? `Уведомления, новых ${count}` : "Уведомления");
  if (current) icon.setAttribute("aria-current", "page");
  else icon.removeAttribute("aria-current");
}

export function inboxList(items, { loading, mini = false } = {}) {
  if (!items) return loading ? '<p class="muted" role="status">Загружаем уведомления…</p>' : "";
  if (!items.length) return '<p class="muted">Новых сообщений о встречах и заявках пока нет.</p>';
  return `<div class="stack">${items.some(item => item.unread) ? `<div class="actions">${button("read-inbox", "Отметить прочитанными", "text")}</div>` : ""}
    <ul class="inbox-list">${items.map(item => {
      const href = mini && item.event ? `#event/${encodeURIComponent(item.event)}` : item.href;
      const message = item.text?.replace(/\nhttps?:\/\/[^\s]+$/, "") || "";
      return `<li class="inbox-item${item.unread ? " is-unread" : ""}"><div class="inbox-meta">${item.unread ? '<span class="inbox-unread-dot" aria-label="Новое"></span>' : ""}<time datetime="${new Date(item.at * 1000).toISOString()}">${escape(formatDate(item.at))}</time></div>
        <p>${escape(message)}</p>${href ? `<div class="actions">${link(href, item.event ? "Открыть встречу" : "Подробнее")}</div>` : ""}</li>`;
    }).join("")}</ul></div>`;
}

export function legacyEvents(data) {
  const activeLegacy = ["upcoming", "active"].includes(data.status) ? data[data.status] : null;
  const rawAnnivDate = new Intl.DateTimeFormat("ru-RU", { dateStyle: "full", timeZone: "Europe/Moscow" })
    .format(Date.parse(`${data.anniversary.date}T12:00:00+03:00`));
  const legacy = [
    {
      id: "anniversary", title: data.anniversary.title, kind: "official", status: "planned",
      starts: Date.parse(`${data.anniversary.date}T12:00:00+03:00`) / 1000,
      dateLabel: rawAnnivDate.charAt(0).toUpperCase() + rawAnnivDate.slice(1),
      description: "Адрес и время сбора объявим позже."
    }
  ];
  if (activeLegacy) {
    legacy.unshift({
      id: "current", title: activeLegacy.title, kind: "official",
      status: data.status === "active" ? "started" : "open",
      starts: Date.parse(activeLegacy.targetTime || data.upcoming.targetTime) / 1000,
      dateLabel: activeLegacy.dateText || activeLegacy.startedText, place: activeLegacy.location?.place,
      description: activeLegacy.location?.description
    });
  }
  for (const item of data.pastEvents || []) {
    legacy.push({
      id: item.id, title: item.title, kind: item.kind || "official", status: item.status || "past",
      starts: Math.floor(Date.parse(item.starts) / 1000), place: item.place, host: item.host,
      description: item.description, gmdPost: item.gmdPost
    });
  }
  return legacy;
}

const SVG_CHEVRON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
const SVG_CALENDAR = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
const SVG_CHECK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
const SVG_PREV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>';
const SVG_NEXT = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>';
const SVG_MINUS = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/></svg>';
const SVG_PLUS = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';

const ccMonthFmt = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });
const ccDateFmt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const ccWeekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const ccTimePresets = ["12:00", "14:00", "16:00", "18:00"];
const pad2 = value => String(value).padStart(2, "0");
const todayMsk = () => new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Europe/Moscow" }).format(Date.now());
const isIsoDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || "");
const isIsoDateTime = value => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || "");

function formatIsoDate(value) {
  if (!isIsoDate(value)) return "";
  const [y, m, d] = value.split("-").map(Number);
  return ccDateFmt.format(new Date(Date.UTC(y, m - 1, d))).replace(/\s*г\.$/, "");
}

function formatIsoDateTime(value) {
  if (!isIsoDateTime(value)) return "";
  const [datePart, timePart] = value.split("T");
  return `${formatIsoDate(datePart)}, ${timePart}`;
}

function parseSelectOptions(wrap) {
  try {
    const parsed = JSON.parse(wrap.dataset.options || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function controlDisplay(wrap, value) {
  const kind = wrap.dataset.customControl;
  const placeholder = wrap.dataset.placeholder || "";
  if (kind === "select") {
    const options = parseSelectOptions(wrap);
    const match = options.find(opt => String(opt.value) === String(value ?? ""));
    if (match) return { text: match.label, isPlaceholder: match.value === "" && options.some(opt => opt.value !== "") };
    return { text: placeholder || "Выбрать", isPlaceholder: true };
  }
  if (kind === "date") {
    const formatted = formatIsoDate(value);
    return formatted ? { text: formatted, isPlaceholder: false } : { text: placeholder || "Выберите дату", isPlaceholder: true };
  }
  if (kind === "datetime") {
    const formatted = formatIsoDateTime(value);
    return formatted ? { text: formatted, isPlaceholder: false } : { text: placeholder || "Выберите дату и время", isPlaceholder: true };
  }
  return { text: value || placeholder, isPlaceholder: !value };
}

export function customSelect({ id = "", name, value = "", options = [], placeholder = "Выбрать", required = false, disabled = false, labelledBy = "" } = {}) {
  const normalized = options.map(opt => Array.isArray(opt)
    ? { value: String(opt[0] ?? ""), label: String(opt[1] ?? "") }
    : {
      value: String(opt?.value ?? ""),
      label: String(opt?.label ?? ""),
      ...(opt?.group ? { group: String(opt.group) } : {})
    });
  const initial = String(value ?? "");
  const match = normalized.find(opt => opt.value === initial);
  const effectiveValue = match ? match.value : (normalized[0]?.value ?? "");
  const display = match ? match.label : (normalized[0]?.label ?? placeholder);
  const isPlaceholder = effectiveValue === "" && normalized.some(opt => opt.value !== "");
  return `<div class="cc-control cc-select" data-custom-control="select" data-placeholder="${escape(placeholder)}" data-options="${escape(JSON.stringify(normalized))}"${required ? ' data-required="true"' : ""}>
    <input type="hidden" name="${escape(name)}" value="${escape(effectiveValue)}"${required ? " required" : ""}${disabled ? " disabled" : ""}>
    <button type="button" class="cc-trigger"${id ? ` id="${escape(id)}"` : ""}${labelledBy ? ` aria-labelledby="${escape(labelledBy)}"` : ""} role="combobox" aria-haspopup="listbox" aria-expanded="false"${disabled ? " disabled" : ""}>
      <span class="cc-value${isPlaceholder ? " is-placeholder" : ""}">${escape(display)}</span>
      <span class="cc-icon cc-chevron" aria-hidden="true">${SVG_CHEVRON}</span>
    </button>
    <p class="cc-error" role="alert" hidden></p>
  </div>`;
}

export function customDateInput({ id = "", name, value = "", min = "", max = "", placeholder = "Выберите дату", required = false, disabled = false, anchorInput = "" } = {}) {
  const clean = isIsoDate(value) ? value : "";
  const formatted = formatIsoDate(clean);
  return `<div class="cc-control cc-date" data-custom-control="date" data-placeholder="${escape(placeholder)}"${required ? ' data-required="true"' : ""}${anchorInput ? ` data-anchor-input="${escape(anchorInput)}"` : ""}>
    <input type="hidden" name="${escape(name)}" value="${escape(clean)}"${min ? ` min="${escape(min)}"` : ""}${max ? ` max="${escape(max)}"` : ""}${required ? " required" : ""}${disabled ? " disabled" : ""}>
    <button type="button" class="cc-trigger"${id ? ` id="${escape(id)}"` : ""} aria-haspopup="dialog" aria-expanded="false"${disabled ? " disabled" : ""}>
      <span class="cc-value${formatted ? "" : " is-placeholder"}">${escape(formatted || placeholder)}</span>
      <span class="cc-icon" aria-hidden="true">${SVG_CALENDAR}</span>
    </button>
    <p class="cc-error" role="alert" hidden></p>
  </div>`;
}

export function customDateTimeInput({ id = "", name, value = "", min = "", max = "", placeholder = "Выберите дату и время", required = false, disabled = false, anchorInput = "" } = {}) {
  const clean = isIsoDateTime(value) ? value : "";
  const formatted = formatIsoDateTime(clean);
  return `<div class="cc-control cc-datetime" data-custom-control="datetime" data-placeholder="${escape(placeholder)}"${required ? ' data-required="true"' : ""}${anchorInput ? ` data-anchor-input="${escape(anchorInput)}"` : ""}>
    <input type="hidden" name="${escape(name)}" value="${escape(clean)}"${min ? ` min="${escape(min)}"` : ""}${max ? ` max="${escape(max)}"` : ""}${required ? " required" : ""}${disabled ? " disabled" : ""}>
    <button type="button" class="cc-trigger"${id ? ` id="${escape(id)}"` : ""} aria-haspopup="dialog" aria-expanded="false"${disabled ? " disabled" : ""}>
      <span class="cc-value${formatted ? "" : " is-placeholder"}">${escape(formatted || placeholder)}</span>
      <span class="cc-icon" aria-hidden="true">${SVG_CALENDAR}</span>
    </button>
    <p class="cc-error" role="alert" hidden></p>
  </div>`;
}

function setControlError(wrap, text) {
  const trigger = wrap.querySelector(".cc-trigger");
  const err = wrap.querySelector(".cc-error");
  if (text) {
    wrap.classList.add("is-invalid");
    trigger?.setAttribute("aria-invalid", "true");
    if (err) {
      err.textContent = text;
      err.hidden = false;
    }
  } else {
    wrap.classList.remove("is-invalid");
    trigger?.removeAttribute("aria-invalid");
    if (err) {
      err.textContent = "";
      err.hidden = true;
    }
  }
}

export function setCustomControlValue(input, nextValue, { dispatch = true } = {}) {
  const wrap = input?.closest("[data-custom-control]");
  if (!wrap) return;
  const value = String(nextValue ?? "");
  const changed = input.value !== value;
  input.value = value;
  const display = controlDisplay(wrap, value);
  const label = wrap.querySelector(".cc-value");
  if (label) {
    label.textContent = display.text;
    label.classList.toggle("is-placeholder", display.isPlaceholder);
  }
  setControlError(wrap, "");
  if (dispatch && changed) {
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

export function enhanceCustomControls(root = document) {
  if (!root) return;
  for (const wrap of root.querySelectorAll("[data-custom-control]")) {
    const input = wrap.querySelector('input[type="hidden"]');
    if (!input) continue;
    const display = controlDisplay(wrap, input.value);
    const label = wrap.querySelector(".cc-value");
    if (label) {
      label.textContent = display.text;
      label.classList.toggle("is-placeholder", display.isPlaceholder);
    }
  }
}

export function validateCustomControls(form, { focus = true, onlyRequired = false } = {}) {
  if (!form) return { valid: true, message: "", firstInvalid: null };
  let firstInvalid = null;
  let firstMessage = "";
  for (const wrap of form.querySelectorAll("[data-custom-control]")) {
    const input = wrap.querySelector('input[type="hidden"]');
    const trigger = wrap.querySelector(".cc-trigger");
    if (!input || input.disabled) continue;
    const kind = wrap.dataset.customControl;
    const required = wrap.dataset.required === "true" || input.hasAttribute("required");
    const value = input.value.trim();
    const min = input.min || input.getAttribute("min") || "";
    const max = input.max || input.getAttribute("max") || "";
    let error = "";
    if (required && !value) {
      error = kind === "select" ? "Выберите вариант." : kind === "datetime" ? "Укажите дату и время." : "Выберите дату.";
    } else if (!onlyRequired && value) {
      if (kind === "date" && !isIsoDate(value)) error = "Укажите корректную дату.";
      else if (kind === "datetime" && !isIsoDateTime(value)) error = "Укажите корректные дату и время.";
      else if (min && value < min) error = kind === "datetime" ? `Не раньше ${formatIsoDateTime(min)}.` : `Не раньше ${formatIsoDate(min)}.`;
      else if (max && value > max) error = kind === "datetime" ? `Не позже ${formatIsoDateTime(max)}.` : `Не позже ${formatIsoDate(max)}.`;
    }
    setControlError(wrap, error);
    if (error && !firstInvalid) {
      firstInvalid = trigger;
      firstMessage = error;
    }
  }
  if (firstInvalid && focus) firstInvalid.focus();
  return { valid: !firstInvalid, message: firstMessage, firstInvalid };
}

let activePopover = null;
let dismissedPopoverDialog = null;
let popoverIdSeq = 0;

export function closeCustomPopovers({ focusTrigger = false, container = null } = {}) {
  if (!activePopover) return;
  if (container && !container.contains(activePopover.pop) && !container.contains(activePopover.trigger)) return;
  const { trigger, pop } = activePopover;
  activePopover = null;
  trigger.setAttribute("aria-expanded", "false");
  trigger.removeAttribute("aria-controls");
  pop.remove();
  if (focusTrigger && trigger.isConnected) trigger.focus();
}

function positionPopover(trigger, pop, { matchWidth = false } = {}) {
  const margin = 8;
  const gap = 6;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rect = trigger.getBoundingClientRect();
  if (matchWidth) {
    const w = Math.min(Math.max(rect.width, 240), vw - margin * 2);
    pop.style.width = `${Math.round(w)}px`;
  }
  const spaceBelow = Math.max(0, vh - rect.bottom - margin - gap);
  const spaceAbove = Math.max(0, rect.top - margin - gap);
  if (matchWidth) {
    pop.style.maxHeight = `${Math.max(160, vh - margin * 2)}px`;
    const naturalH = pop.getBoundingClientRect().height;
    const placeBelow = spaceBelow >= Math.min(naturalH, 320) || spaceBelow >= spaceAbove;
    const available = placeBelow ? spaceBelow : spaceAbove;
    const capped = Math.max(140, Math.min(360, available));
    pop.style.maxHeight = `${Math.round(capped)}px`;
    const popRect = pop.getBoundingClientRect();
    const popW = Math.min(popRect.width, vw - margin * 2);
    const popH = Math.min(popRect.height, capped);
    let left = rect.left;
    if (left + popW > vw - margin) left = rect.right - popW;
    left = Math.max(margin, Math.min(left, vw - popW - margin));
    const top = placeBelow
      ? Math.min(rect.bottom + gap, vh - popH - margin)
      : Math.max(margin, rect.top - popH - gap);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    return;
  }
  pop.style.maxHeight = `${Math.max(180, vh - margin * 2)}px`;
  const popRect = pop.getBoundingClientRect();
  const popW = Math.min(popRect.width, vw - margin * 2);
  const popH = Math.min(popRect.height, vh - margin * 2);
  let left = rect.left;
  if (left + popW > vw - margin) left = rect.right - popW;
  left = Math.max(margin, Math.min(left, vw - popW - margin));
  let top;
  if (spaceBelow >= popH || spaceBelow >= spaceAbove) {
    top = rect.bottom + gap;
    if (top + popH > vh - margin) top = Math.max(margin, vh - popH - margin);
  } else {
    top = rect.top - popH - gap;
    if (top < margin) top = margin;
  }
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function clampDateTime(iso, min, max) {
  if (!isIsoDateTime(iso)) return iso;
  let next = iso;
  if (min && isIsoDateTime(min) && next < min) next = min;
  if (max && isIsoDateTime(max) && next > max) next = max;
  return next;
}

function resolveInitialMonth(wrap, input, today) {
  const valueDate = input.value?.slice(0, 10);
  if (isIsoDate(valueDate)) return valueDate.slice(0, 7);
  const anchorName = wrap.dataset.anchorInput;
  if (anchorName && input.form?.elements?.[anchorName]?.value) {
    const anchorDate = input.form.elements[anchorName].value.slice(0, 10);
    if (isIsoDate(anchorDate)) return anchorDate.slice(0, 7);
  }
  const minDate = (input.min || input.getAttribute("min") || "").slice(0, 10);
  if (isIsoDate(minDate) && minDate > today) return minDate.slice(0, 7);
  const maxDate = (input.max || input.getAttribute("max") || "").slice(0, 10);
  if (isIsoDate(maxDate) && maxDate < today) return maxDate.slice(0, 7);
  return today.slice(0, 7);
}

function renderSelectPopover(state) {
  const { pop, options, input } = state;
  const current = input.value;
  let lastGroup = "";
  pop.innerHTML = `<div class="cc-listbox" role="listbox">${options.map((opt, idx) => {
    const selected = opt.value === current;
    const heading = opt.group && opt.group !== lastGroup
      ? `<div class="cc-group-label" role="presentation">${escape(lastGroup = opt.group)}</div>`
      : "";
    return `${heading}<button type="button" role="option" class="cc-option${idx === state.activeIndex ? " is-active" : ""}" data-cc-index="${idx}" aria-selected="${selected}" tabindex="-1">
      <span>${escape(opt.label)}</span>${selected ? `<span class="cc-check" aria-hidden="true">${SVG_CHECK}</span>` : ""}
    </button>`;
  }).join("")}</div>`;
}

function renderCalendarPopover(state) {
  const { pop, input, kind, viewMonth } = state;
  const today = todayMsk();
  const minRaw = input.min || input.getAttribute("min") || "";
  const maxRaw = input.max || input.getAttribute("max") || "";
  const minDate = minRaw.slice(0, 10);
  const maxDate = maxRaw.slice(0, 10);
  const required = state.wrap.dataset.required === "true" || input.hasAttribute("required");
  const selectedDate = input.value ? input.value.slice(0, 10) : "";
  const [year, monthNum] = viewMonth.split("-").map(Number);
  const first = new Date(Date.UTC(year, monthNum - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const prevEnd = new Date(Date.UTC(year, monthNum - 1, 0)).toISOString().slice(0, 10);
  const nextStart = new Date(Date.UTC(year, monthNum, 1)).toISOString().slice(0, 10);
  const prevDisabled = isIsoDate(minDate) && prevEnd < minDate;
  const nextDisabled = isIsoDate(maxDate) && nextStart > maxDate;
  const todayDisabled = (isIsoDate(minDate) && today < minDate) || (isIsoDate(maxDate) && today > maxDate);

  const cells = [];
  for (let i = 0; i < offset; i++) cells.push('<span class="cc-cal-blank" aria-hidden="true"></span>');
  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const iso = `${viewMonth}-${pad2(dayNum)}`;
    const disabled = (isIsoDate(minDate) && iso < minDate) || (isIsoDate(maxDate) && iso > maxDate);
    const selected = iso === selectedDate;
    const isToday = iso === today;
    cells.push(`<button type="button" class="cc-cal-day${isToday ? " is-today" : ""}" data-cc-day="${iso}" aria-selected="${selected}"${disabled ? " disabled" : ""}><span>${dayNum}</span></button>`);
  }

  let timeMarkup = "";
  if (kind === "datetime") {
    const [hh, mm] = (isIsoDateTime(input.value) ? input.value.slice(11, 16) : state.time || "14:00").split(":");
    const currentHM = `${hh}:${mm}`;
    let gridMarkup = "";
    if (state.timePanel === "hour") {
      gridMarkup = `<div class="cc-time-panel" role="group" aria-label="Часы">${Array.from({ length: 24 }, (_, h) => {
        const label = pad2(h);
        return `<button type="button" class="cc-time-cell" data-cc-hour="${label}" aria-selected="${label === hh}">${label}</button>`;
      }).join("")}</div>`;
    } else if (state.timePanel === "minute") {
      gridMarkup = `<div class="cc-time-panel is-minutes" role="group" aria-label="Минуты">${Array.from({ length: 12 }, (_, idx) => {
        const label = pad2(idx * 5);
        return `<button type="button" class="cc-time-cell" data-cc-minute="${label}" aria-selected="${label === mm}">${label}</button>`;
      }).join("")}</div>`;
    }
    timeMarkup = `<div class="cc-time">
      <div class="cc-time-bar">
        <span class="cc-time-label">Время (МСК)</span>
        <div class="cc-time-steppers">
          <div class="cc-time-group">
            <button type="button" class="cc-step-btn" data-cc-step="hour:-1" aria-label="Час назад">${SVG_MINUS}</button>
            <button type="button" class="cc-time-readout" data-cc-time-panel="hour" aria-expanded="${state.timePanel === "hour"}" aria-label="Выбрать час">${hh}</button>
            <button type="button" class="cc-step-btn" data-cc-step="hour:1" aria-label="Час вперёд">${SVG_PLUS}</button>
          </div>
          <span class="cc-time-sep" aria-hidden="true">:</span>
          <div class="cc-time-group">
            <button type="button" class="cc-step-btn" data-cc-step="minute:-5" aria-label="На 5 минут назад">${SVG_MINUS}</button>
            <button type="button" class="cc-time-readout" data-cc-time-panel="minute" aria-expanded="${state.timePanel === "minute"}" aria-label="Выбрать минуты">${mm}</button>
            <button type="button" class="cc-step-btn" data-cc-step="minute:5" aria-label="На 5 минут вперёд">${SVG_PLUS}</button>
          </div>
        </div>
      </div>
      ${gridMarkup}
      <div class="cc-time-presets">${ccTimePresets.map(preset =>
        `<button type="button" class="cc-preset" data-cc-preset="${preset}" aria-pressed="${preset === currentHM && !!selectedDate}">${preset}</button>`
      ).join("")}</div>
    </div>`;
  }

  const canClear = !required && !!input.value;
  pop.innerHTML = `<div class="cc-picker" role="dialog" aria-label="${kind === "datetime" ? "Выбор даты и времени" : "Выбор даты"}">
    <div class="cc-cal-head">
      <button type="button" class="cc-cal-nav" data-cc-month="-1" aria-label="Предыдущий месяц"${prevDisabled ? " disabled" : ""}>${SVG_PREV}</button>
      <div class="cc-cal-title">${escape(ccMonthFmt.format(first).replace(/\s*г\.$/, ""))}</div>
      <button type="button" class="cc-cal-nav" data-cc-month="1" aria-label="Следующий месяц"${nextDisabled ? " disabled" : ""}>${SVG_NEXT}</button>
    </div>
    <div class="cc-cal-weekdays">${ccWeekdays.map(day => `<span>${day}</span>`).join("")}</div>
    <div class="cc-cal-grid">${cells.join("")}</div>
    ${timeMarkup}
    <div class="cc-cal-foot">
      <div class="cc-cal-foot-left">
        <button type="button" class="btn text cc-foot-btn" data-cc-today${todayDisabled ? " disabled" : ""}>Сегодня</button>
        ${canClear ? '<button type="button" class="btn text cc-foot-btn" data-cc-clear>Очистить</button>' : ""}
      </div>
      ${kind === "datetime" ? '<button type="button" class="btn primary cc-foot-btn" data-cc-done>Готово</button>' : ""}
    </div>
  </div>`;
}

function openCustomPopover(wrap, { initialIndex } = {}) {
  const trigger = wrap.querySelector(".cc-trigger");
  const input = wrap.querySelector('input[type="hidden"]');
  if (!trigger || !input || trigger.disabled || input.disabled) return;
  if (activePopover?.trigger === trigger) {
    closeCustomPopovers();
    return;
  }
  closeCustomPopovers();
  const kind = wrap.dataset.customControl;
  const pop = document.createElement("div");
  pop.className = "cc-popover";
  pop.id = `cc-pop-${++popoverIdSeq}`;
  const host = trigger.closest("dialog") || document.body;
  host.append(pop);
  trigger.setAttribute("aria-expanded", "true");
  trigger.setAttribute("aria-controls", pop.id);

  if (kind === "select") {
    const options = parseSelectOptions(wrap);
    const currentIdx = Math.max(0, options.findIndex(opt => opt.value === input.value));
    const state = { wrap, trigger, input, pop, kind, options, activeIndex: initialIndex ?? currentIdx };
    activePopover = state;
    renderSelectPopover(state);
    positionPopover(trigger, pop, { matchWidth: true });
    const activeBtn = pop.querySelector(`[data-cc-index="${state.activeIndex}"]`);
    activeBtn?.focus({ preventScroll: true });
    activeBtn?.scrollIntoView({ block: "nearest" });
  } else {
    const today = todayMsk();
    const state = {
      wrap, trigger, input, pop, kind,
      viewMonth: resolveInitialMonth(wrap, input, today),
      time: isIsoDateTime(input.value) ? input.value.slice(11, 16) : "14:00",
      timePanel: ""
    };
    activePopover = state;
    renderCalendarPopover(state);
    positionPopover(trigger, pop);
    const target = pop.querySelector('.cc-cal-day[aria-selected="true"]') || pop.querySelector(".cc-cal-day:not(:disabled)") || pop.querySelector(".cc-cal-nav:not(:disabled)");
    target?.focus({ preventScroll: true });
  }
}

function applyDateTime(state, dateIso, timeStr) {
  const minRaw = state.input.min || state.input.getAttribute("min") || "";
  const maxRaw = state.input.max || state.input.getAttribute("max") || "";
  const clamped = clampDateTime(`${dateIso}T${timeStr}`, minRaw, maxRaw);
  state.time = clamped.slice(11, 16);
  state.viewMonth = clamped.slice(0, 7);
  setCustomControlValue(state.input, clamped);
}

function defaultDateForTimeEdit(state) {
  const current = state.input.value?.slice(0, 10);
  if (isIsoDate(current)) return current;
  const anchorName = state.wrap.dataset.anchorInput;
  const anchorDate = anchorName && state.input.form?.elements?.[anchorName]?.value?.slice(0, 10);
  const base = isIsoDate(anchorDate) ? anchorDate : todayMsk();
  const minDate = (state.input.min || state.input.getAttribute("min") || "").slice(0, 10);
  const maxDate = (state.input.max || state.input.getAttribute("max") || "").slice(0, 10);
  if (isIsoDate(minDate) && base < minDate) return minDate;
  if (isIsoDate(maxDate) && base > maxDate) return maxDate;
  return base;
}

function handlePopoverClick(event) {
  if (!activePopover) return;
  const state = activePopover;
  const target = event.target.closest("button");
  if (!target || !state.pop.contains(target)) return;
  event.preventDefault();
  event.stopPropagation();

  if (state.kind === "select" && target.dataset.ccIndex !== undefined) {
    const opt = state.options[Number(target.dataset.ccIndex)];
    if (opt) setCustomControlValue(state.input, opt.value);
    closeCustomPopovers({ focusTrigger: true });
    return;
  }

  if (target.dataset.ccMonth !== undefined) {
    const delta = Number(target.dataset.ccMonth);
    const [y, m] = state.viewMonth.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1 + delta, 1));
    state.viewMonth = `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}`;
    renderCalendarPopover(state);
    positionPopover(state.trigger, state.pop);
    state.pop.querySelector(`[data-cc-month="${delta}"]`)?.focus({ preventScroll: true });
    return;
  }

  if (target.dataset.ccDay) {
    if (state.kind === "date") {
      setCustomControlValue(state.input, target.dataset.ccDay);
      closeCustomPopovers({ focusTrigger: true });
    } else {
      applyDateTime(state, target.dataset.ccDay, state.time || "14:00");
      renderCalendarPopover(state);
      positionPopover(state.trigger, state.pop);
    }
    return;
  }

  if (target.hasAttribute("data-cc-today")) {
    const today = todayMsk();
    if (state.kind === "date") {
      setCustomControlValue(state.input, today);
      closeCustomPopovers({ focusTrigger: true });
    } else {
      applyDateTime(state, today, state.time || "14:00");
      renderCalendarPopover(state);
      positionPopover(state.trigger, state.pop);
    }
    return;
  }

  if (target.hasAttribute("data-cc-clear")) {
    setCustomControlValue(state.input, "");
    closeCustomPopovers({ focusTrigger: true });
    return;
  }

  if (target.hasAttribute("data-cc-done")) {
    closeCustomPopovers({ focusTrigger: true });
    return;
  }

  if (target.dataset.ccTimePanel) {
    const panel = target.dataset.ccTimePanel;
    state.timePanel = state.timePanel === panel ? "" : panel;
    renderCalendarPopover(state);
    positionPopover(state.trigger, state.pop);
    return;
  }

  if (target.dataset.ccStep) {
    const [unit, rawDelta] = target.dataset.ccStep.split(":");
    const delta = Number(rawDelta);
    let [h, m] = (state.time || "14:00").split(":").map(Number);
    if (unit === "hour") h = (h + delta + 24) % 24;
    else m = (m + delta + 60) % 60;
    applyDateTime(state, defaultDateForTimeEdit(state), `${pad2(h)}:${pad2(m)}`);
    renderCalendarPopover(state);
    positionPopover(state.trigger, state.pop);
    return;
  }

  if (target.dataset.ccHour !== undefined) {
    const [, m] = (state.time || "14:00").split(":");
    state.timePanel = "";
    applyDateTime(state, defaultDateForTimeEdit(state), `${target.dataset.ccHour}:${m}`);
    renderCalendarPopover(state);
    positionPopover(state.trigger, state.pop);
    return;
  }

  if (target.dataset.ccMinute !== undefined) {
    const [h] = (state.time || "14:00").split(":");
    state.timePanel = "";
    applyDateTime(state, defaultDateForTimeEdit(state), `${h}:${target.dataset.ccMinute}`);
    renderCalendarPopover(state);
    positionPopover(state.trigger, state.pop);
    return;
  }

  if (target.dataset.ccPreset) {
    state.timePanel = "";
    applyDateTime(state, defaultDateForTimeEdit(state), target.dataset.ccPreset);
    renderCalendarPopover(state);
    positionPopover(state.trigger, state.pop);
  }
}

function bindCustomControlEvents() {
  document.addEventListener("pointerdown", event => {
    if (!activePopover) return;
    const label = event.target.closest?.("label");
    if (activePopover.pop.contains(event.target) || activePopover.trigger.contains(event.target) || label?.control === activePopover.trigger) return;
    const hostDialog = activePopover.pop.closest("dialog");
    if (hostDialog) {
      dismissedPopoverDialog = hostDialog;
      setTimeout(() => { if (dismissedPopoverDialog === hostDialog) dismissedPopoverDialog = null; }, 0);
    }
    closeCustomPopovers();
  }, true);

  document.addEventListener("click", event => {
    if (activePopover && activePopover.pop.contains(event.target)) {
      handlePopoverClick(event);
      return;
    }
    const trigger = event.target.closest(".cc-trigger");
    if (!trigger) return;
    const wrap = trigger.closest("[data-custom-control]");
    if (!wrap) return;
    event.preventDefault();
    openCustomPopover(wrap);
  });

  document.addEventListener("keydown", event => {
    if (activePopover) {
      const state = activePopover;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        const hostDialog = state.pop.closest("dialog");
        if (hostDialog) {
          dismissedPopoverDialog = hostDialog;
          setTimeout(() => { if (dismissedPopoverDialog === hostDialog) dismissedPopoverDialog = null; }, 0);
        }
        closeCustomPopovers({ focusTrigger: true });
        return;
      }
      if (event.key === "Tab") {
        closeCustomPopovers();
        return;
      }
      if (state.kind === "select") {
        const count = state.options.length;
        if (!count) return;
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          if (event.key === "ArrowDown") state.activeIndex = (state.activeIndex + 1) % count;
          else if (event.key === "ArrowUp") state.activeIndex = (state.activeIndex - 1 + count) % count;
          else if (event.key === "Home") state.activeIndex = 0;
          else state.activeIndex = count - 1;
          for (const btn of state.pop.querySelectorAll(".cc-option")) {
            const active = Number(btn.dataset.ccIndex) === state.activeIndex;
            btn.classList.toggle("is-active", active);
            if (active) {
              btn.focus({ preventScroll: true });
              btn.scrollIntoView({ block: "nearest" });
            }
          }
          return;
        }
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          const opt = state.options[state.activeIndex];
          if (opt) setCustomControlValue(state.input, opt.value);
          closeCustomPopovers({ focusTrigger: true });
          return;
        }
      }
      return;
    }

    const trigger = event.target.closest?.(".cc-trigger");
    if (!trigger) return;
    const wrap = trigger.closest("[data-custom-control]");
    if (!wrap) return;
    if (["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      if (wrap.dataset.customControl === "select") {
        const options = parseSelectOptions(wrap);
        const input = wrap.querySelector('input[type="hidden"]');
        const currentIdx = Math.max(0, options.findIndex(opt => opt.value === input?.value));
        const nextIdx = event.key === "ArrowDown" ? Math.min(options.length - 1, currentIdx) : Math.max(0, currentIdx);
        openCustomPopover(wrap, { initialIndex: nextIdx });
      } else {
        openCustomPopover(wrap);
      }
    }
  }, true);

  window.addEventListener("scroll", event => {
    if (!activePopover) return;
    if (activePopover.pop.contains(event.target)) return;
    if (!activePopover.trigger.isConnected) {
      closeCustomPopovers();
      return;
    }
    const rect = activePopover.trigger.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      closeCustomPopovers();
      return;
    }
    positionPopover(activePopover.trigger, activePopover.pop, { matchWidth: activePopover.kind === "select" });
  }, true);

  window.addEventListener("resize", () => {
    if (!activePopover) return;
    if (!activePopover.trigger.isConnected) {
      closeCustomPopovers();
      return;
    }
    positionPopover(activePopover.trigger, activePopover.pop, { matchWidth: activePopover.kind === "select" });
  });

  window.addEventListener("hashchange", () => closeCustomPopovers());
  window.addEventListener("popstate", () => closeCustomPopovers());
}

if (typeof document !== "undefined") bindCustomControlEvents();
