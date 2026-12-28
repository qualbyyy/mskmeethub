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
export const rsvp = { going: "Вы записаны", maybe: "Возможно, пойдёте", queue: "Вы в очереди" };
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

export async function api(route, { id, query, data, session } = {}) {
  const url = new URL(API);
  url.search = new URLSearchParams({ route, ...(id ? { id } : {}), ...query });
  const headers = new Headers();
  if (session) headers.set("Authorization", `Bearer ${session}`);
  if (data) headers.set("Content-Type", "application/json");
  activeRequests++;
  updateLoader();
  try {
    let response;
    try {
      response = await fetch(url, { headers, method: data ? "POST" : "GET", body: data ? JSON.stringify(data) : undefined,
        credentials: "omit", cache: "no-store", signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined });
    } catch {
      throw new Error("Не удалось загрузить календарь. Если не открывается, включите VPN и обновите страницу.");
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.error || "Запрос не удалось выполнить."), { status: response.status, code: result.code });
    return result;
  } finally {
    activeRequests--;
    updateLoader();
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
    startedOutside = event.target === node && isOutside(event);
  });
  node.addEventListener("click", event => {
    if (startedOutside && event.target === node && isOutside(event)) node.close(closeValue);
    startedOutside = false;
  });
  node.addEventListener("cancel", event => {
    event.preventDefault();
    node.close(closeValue);
  });
}

export function dialog(heading, content, label) {
  const opener = document.activeElement;
  const node = document.createElement("dialog");
  node.innerHTML = `<form method="dialog" class="stack"><h2>${escape(heading)}</h2>${content}
    <div class="actions"><button class="btn primary" value="yes">${escape(label)}</button><button class="btn" value="no" formnovalidate>Отмена</button></div></form>`;
  bindDialogDismiss(node, "no");
  document.body.append(node);
  node.showModal();
  return new Promise(resolve => node.addEventListener("close", () => {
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
        <p class="muted">Спасибо, сообщение дошло. Посмотрим и поправим.</p>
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
  const screens = ["settings", "events", "mine", "manage", "form", "profile", "event", "invite", "account", "rules", "access", "inbox"];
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
  const today = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Europe/Moscow" }).format(Date.now());
  return `<form class="access-panel stack" data-access-form>
    ${state === "declined" ? notice("Владелец отклонил прошлую заявку. Можно выбрать другие даты.") : ""}
    <div class="access-dates">
      <label class="field"><span>Первый день</span><input required type="date" name="first" min="${today}"></label>
      <label class="field"><span>Последний день</span><input required type="date" name="last" min="${today}"></label>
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
        (root.querySelector(".access-panel h2") || root.querySelector(".access-panel input"))?.focus();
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
      first.form.elements.last.min = first.value || first.min;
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
    void refresh(form.querySelector('[type="submit"]'), Object.fromEntries(new FormData(form)));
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
