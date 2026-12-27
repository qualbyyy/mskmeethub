const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const cloud = location.hostname.endsWith(".pages.dev");
const API = local || cloud ? new URL("./api/hub", location.href) : new URL("https://mskmeethub.pages.dev/api/hub");
export const main = document.querySelector("#main");
export const statuses = {
  open: "Запись открыта", search: "Ищем хоста", reschedule: "Ожидает переноса", cancelled: "Отменено",
  started: "Началась", past: "Прошла", pending: "На проверке", draft: "Черновик", changes: "Нужны уточнения",
  rejected: "Отклонена", expired: "Дата прошла", planned: "Детали уточняются"
};
export const kinds = { meet: "Встреча", official: "Сходка" };
export const rsvp = { going: "Вы записаны", maybe: "Возможно пойдёте", queue: "Вы в очереди" };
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

export const button = (action, label, variant = "") =>
  `<button type="button" class="btn ${variant === true ? "primary" : escape(variant)}" data-action="${escape(action)}">${escape(label)}</button>`;
export const notice = message => message ? `<p class="notice" role="status">${escape(message)}</p>` : "";
export const formatDate = seconds => new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "long", timeStyle: "short", timeZone: "Europe/Moscow"
}).format(seconds * 1000) + " МСК";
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
  let response;
  try {
    response = await fetch(url, { headers, method: data ? "POST" : "GET", body: data ? JSON.stringify(data) : undefined,
      credentials: "omit", cache: "no-store", signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined });
  } catch {
    throw new Error("Связь с календарём прервалась. Попробуйте ещё раз.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || "Запрос не удалось выполнить."), { status: response.status, code: result.code });
  return result;
}

const dayLabel = new Intl.DateTimeFormat("ru-RU", { day: "numeric", timeZone: "Europe/Moscow" });
const monthLabel = new Intl.DateTimeFormat("ru-RU", { month: "short", timeZone: "Europe/Moscow" });
const timeLabel = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });

export function card(event, url, extra = "") {
  const date = event.starts && event.status !== "reschedule" ? new Date(event.starts * 1000) : null;
  const schedule = date && !event.dateLabel ? `${timeLabel.format(date)} МСК` : "";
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
  ${event.status === "reschedule" ? notice("По прежней дате встреча не состоится. Состав и очередь сохраняются до объявления новой даты.") : ""}
  ${event.status === "search" ? notice("Встрече нужен новый хост. Запись временно на паузе, прежние участники сохраняются.") : ""}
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
    `<div><dt>${escape(label)}</dt><dd class="details">${escape(value)}</dd></div>`).join("")}</dl>` : ""}`;
}

export function dialog(heading, content, label) {
  const node = document.createElement("dialog");
  node.innerHTML = `<form method="dialog" class="stack"><h2>${escape(heading)}</h2>${content}
    <div class="actions"><button class="btn primary" value="yes">${escape(label)}</button><button class="btn" value="no" formnovalidate>Отмена</button></div></form>`;
  node.addEventListener("click", event => { if (event.target === node) node.close("no"); });
  document.body.append(node);
  node.showModal();
  return new Promise(resolve => node.addEventListener("close", () => {
    const form = new FormData(node.querySelector("form"));
    resolve(node.returnValue === "yes" ? Object.fromEntries(form) : null);
    node.remove();
  }, { once: true }));
}

export function openBugReport({ session, source = "site" } = {}) {
  const node = document.createElement("dialog");
  node.innerHTML = `<form class="stack" novalidate>
    <h2>Сообщить об ошибке</h2>
    <p class="muted">Опишите, что не сработало, сообщение сразу уйдёт организаторам в Telegram.</p>
    <label class="field"><span>Что случилось</span>
      <textarea name="text" required minlength="10" maxlength="1500" placeholder="Например: нажал на дату в календаре, но список не обновился"></textarea>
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
  node.addEventListener("click", event => {
    if (event.target === node || event.target.matches("[data-close]")) node.close();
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
          page: `${source}:${location.search}${location.hash || "#"}`,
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
  node.addEventListener("close", () => node.remove(), { once: true });
}

export function bindBugReport({ getSession, source = "site" } = {}) {
  document.addEventListener("click", event => {
    const control = event.target.closest('[data-action="bug-report"]');
    if (!control) return;
    openBugReport({ session: getSession?.(), source });
  });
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
      description: item.description
    });
  }
  return legacy;
}
