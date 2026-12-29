import { accessForm, accessIntro, accessTitle, api, awardsBanner, backLink, bindAccessForm, bindBugReport, button, card, customDateTimeInput, customSelect, escape, formatDate, gmdPostLink, inboxList, infoDate, kinds, legacyEvents, link, main, mountAwards, notice, random, rsvp, statuses, title, updateInboxIcon, validateCustomControls } from "./hub-ui.js?v=20261229-3";

const sessionKey = "hub.web.session";
const attemptKey = "hub.web.login";
const profileKey = "hub.web.me";
const awardsReturnKey = "hub.web.awardsReturn";
const group = "https://t.me/mskmeethub";
const legacy = legacyEvents(MEETUP_DATA);

const filterNames = { all: "Все", official: "Сходки", meet: "Встречи", past: "Прошедшие" };
let filter = "all";
let month = "";
let day = "";
let monthDir = 0;
let catalog;
let me = (() => {
  try {
    const raw = (localStorage.getItem(sessionKey) || sessionStorage.getItem(sessionKey)) && localStorage.getItem(profileKey);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
})();
let message = "";
let accountLoading = false;
let pollTimer;
let polling = false;
let cancellingLogin = false;
let loginMessage = "";
let generation = 0;
let busy = false;
let proposeIntent = false;
let proposeDate = "";
let webDraft = null;
let lastView = "";
let renderedUrl = location.href;
let access;
let notifications;

const accessPage = () => location.hash === "#access";
const inboxPage = () => location.hash === "#inbox";
const accountPage = () => location.hash === "#account" || accessPage() || inboxPage();
const rulesPage = () => location.hash === "#rules";
const awardsPage = () => location.hash === "#awards" || location.hash === "#awards/edit";
const session = () => {
  try {
    const persistent = localStorage.getItem(sessionKey);
    if (persistent) return persistent;
  } catch { /* Storage is unavailable in an embedded browser. */ }
  try { return sessionStorage.getItem(sessionKey); }
  catch { return null; }
};
const saveSession = value => {
  try { localStorage.setItem(sessionKey, value); } catch { /* fallback */ }
  try { sessionStorage.setItem(sessionKey, value); } catch { /* fallback */ }
};
const clearSession = () => {
  try { localStorage.removeItem(sessionKey); } catch { /* fallback */ }
  try { sessionStorage.removeItem(sessionKey); } catch { /* fallback */ }
  try { localStorage.removeItem(profileKey); } catch { /* fallback */ }
};
const saveProfile = profile => {
  me = profile;
  try {
    if (profile) localStorage.setItem(profileKey, JSON.stringify(profile));
    else localStorage.removeItem(profileKey);
  } catch { /* quota */ }
};
const attempt = () => {
  try { return JSON.parse(sessionStorage.getItem(attemptKey)); }
  catch { return null; }
};
const loginRequest = ({ challenge, proof }) => ({ data: { challenge, proof }, silent: true });
const wantsAwardsReturn = () => {
  try { return sessionStorage.getItem(awardsReturnKey) === "1"; }
  catch { return false; }
};
const setAwardsReturn = value => {
  try {
    if (value) sessionStorage.setItem(awardsReturnKey, "1");
    else sessionStorage.removeItem(awardsReturnKey);
  } catch { /* fallback */ }
};
const eventId = () => new URLSearchParams(location.search).get("event");
const eventURL = event => event.href || `./?event=${encodeURIComponent(event.id)}`;
const calendarDate = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Europe/Moscow" });
const monthLabel = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" });
const fullDayLabel = new Intl.DateTimeFormat("ru-RU", { dateStyle: "full", timeZone: "UTC" });
const monthDate = value => new Date(`${value}-01T12:00:00Z`);
const dateOf = event => event.starts && event.status !== "reschedule" ? calendarDate.format(event.starts * 1000) : "";

function safeAuthUrl(raw) {
  try {
    const parsed = new URL(raw, location.href);
    if (parsed.protocol === "https:") return parsed.href;
    if (["localhost", "127.0.0.1"].includes(location.hostname) && parsed.origin === location.origin) return parsed.href;
  } catch { /* Invalid URL */ }
  return "";
}

function avatarMarkup(user, size = "sm") {
  const initial = escape((user?.name || "?").trim().charAt(0).toUpperCase() || "?");
  if (user?.avatar && /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(user.avatar)) {
    return `<span class="avatar avatar-${size}"><img src="${escape(user.avatar)}" alt=""></span>`;
  }
  return `<span class="avatar avatar-${size}" aria-hidden="true">${initial}</span>`;
}

function calendarMonth(events, today) {
  if (month) return month;
  const dates = events.map(dateOf).filter(Boolean).sort();
  const firstUpcoming = dates.find(date => date >= today);
  const best = filter === "past" ? dates.at(-1) : firstUpcoming || dates.at(-1);
  return (best || today).slice(0, 7);
}

function monthGrid(value, events, today) {
  const first = monthDate(value);
  const offset = (first.getUTCDay() + 6) % 7;
  const end = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const byDate = new Map();
  for (const event of events) {
    const date = dateOf(event);
    const entry = byDate.get(date) || { count: 0, official: false, upcoming: false };
    entry.count += 1;
    if (event.kind === "official") entry.official = true;
    if (!["past", "cancelled"].includes(event.status)) entry.upcoming = true;
    byDate.set(date, entry);
  }
  const weeks = Array.from({ length: 6 }, (_, week) =>
    `<tr>${Array.from({ length: 7 }, (_, column) => {
      const number = week * 7 + column + 1 - offset;
      if (number < 1 || number > end) return "<td></td>";
      const date = `${value}-${String(number).padStart(2, "0")}`;
      const entry = byDate.get(date);
      const current = date === today ? 'aria-current="date"' : "";
      const pastClass = entry && !entry.upcoming ? " is-past" : "";
      return `<td><button type="button" class="calendar-day${entry ? " has-event" : ""}${entry?.official ? " is-official" : ""}${pastClass}" data-action="day:${date}" aria-pressed="${date === day}"
            aria-label="${escape(fullDayLabel.format(new Date(date)))}. ${entry ? `${entry.official ? "Сходка. " : ""}Событий: ${entry.count}` : "Событий нет"}" ${current}><span>${number}</span></button></td>`;
    }).join("")}</tr>`
  ).join("");
  const weekdays = [["Пн", "Понедельник"], ["Вт", "Вторник"], ["Ср", "Среда"], ["Чт", "Четверг"],
    ["Пт", "Пятница"], ["Сб", "Суббота"], ["Вс", "Воскресенье"]];
  const slideClass = monthDir > 0 ? " slide-next" : monthDir < 0 ? " slide-prev" : "";
  return `<div class="month-panel" data-month="${value}">
    <div class="month-toolbar">
      <button type="button" class="month-step" data-action="month:-1" aria-label="Предыдущий месяц"><span class="chevron" aria-hidden="true"></span></button>
      <h3 id="month-title">${escape(monthLabel.format(first))}</h3>
      <button type="button" class="month-step" data-action="month:1" aria-label="Следующий месяц"><span class="chevron" aria-hidden="true"></span></button>
    </div>
    <table class="month-grid${slideClass}" aria-labelledby="month-title">
      <thead><tr>${weekdays.map(([short, name]) => `<th scope="col" aria-label="${name}">${short}</th>`).join("")}</tr></thead>
      <tbody>${weeks}</tbody>
    </table>
    <div class="calendar-legend" aria-hidden="true">
      <span><i class="legend-dot official"></i>Сходка</span>
      <span><i class="legend-dot meet"></i>Встреча</span>
    </div>
  </div>`;
}

function renderCalendar() {
  const all = [...(catalog?.events || []), ...legacy];
  const featured = legacy.find(event => event.id === "current") || legacy[0];
  const today = calendarDate.format(Date.now());
  const visible = all.filter(event => {
    const past = ["past", "cancelled"].includes(event.status);
    return filter === "past" ? past : (filter === "all" || event.kind === filter);
  }).sort((a, b) => (dateOf(a) || "9999").localeCompare(dateOf(b) || "9999") || (a.starts || 0) - (b.starts || 0));
  const currentMonth = calendarMonth(visible, today);
  const dated = visible.filter(event => dateOf(event).startsWith(currentMonth));
  if (day && !day.startsWith(currentMonth)) day = "";
  const agenda = day ? dated.filter(event => dateOf(event) === day) : dated;
  const unscheduled = day ? [] : visible.filter(event => !dateOf(event));
  const date = featured.id === "anniversary" ? new Intl.DateTimeFormat("ru-RU", {
    day: "numeric", month: "long", timeZone: "Europe/Moscow"
  }).format(featured.starts * 1000) : featured.dateLabel;
  main.innerHTML = `
    <div class="intro">
      <div><h1>Афиша встреч</h1><p class="intro-subtitle">Сходки игроков Geometry Dash в Москве</p></div>
      <div class="actions intro-actions">
        <a class="access-link" href="./#access">Я не из Москвы</a>
        <a class="propose-btn" href="./#account" data-action="propose">Предложить встречу</a>
      </div>
    </div>
    <section class="hero" aria-labelledby="featured-title">
      <div class="hero-photo" aria-hidden="true"><img src="./assets/kremlin-winter.webp" width="1536" height="1024" alt="" fetchpriority="high"></div>
      <div class="hero-copy">
        ${date ? `<time>${escape(date)}</time>` : ""}
        <h2 id="featured-title">${escape(featured.title)}</h2>
        <p>${escape(featured.place || featured.description)}</p>
        ${featured.status === "open" ? '<p class="hero-registration">Запись открыта</p>' : ""}
        <div class="actions">${link(eventURL(featured), "Подробнее")}</div>
      </div>
    </section>
    ${awardsBanner("./#awards", catalog?.awardsStage)}
    <section class="section calendar" id="calendar" aria-labelledby="calendar-title">
      <h2 id="calendar-title">Календарь</h2>
      <div class="filter-bar">
        <div class="filters" aria-label="Тип события">${Object.entries(filterNames).filter(([key]) => key !== "past").map(([key, label]) =>
          `<button type="button" data-action="filter:${key}" aria-pressed="${filter === key}">${label}</button>`).join("")}</div>
        <button type="button" class="past-filter" data-action="filter:past" aria-pressed="${filter === "past"}">Прошедшие</button>
      </div>
      ${notice(message)}
      <div class="calendar-layout">
        ${monthGrid(currentMonth, dated, today)}
        <div class="calendar-events">
          <section class="calendar-agenda" id="calendar-agenda" aria-label="События">
            <div class="section-head"><h3>${day ? escape(dayLabel.format(new Date(day))) : "События месяца"}</h3>
              ${day ? button("calendar-reset", "Весь месяц", "text") : ""}</div>
            <div class="event-list">${agenda.map(event => card(event, eventURL(event))).join("")}</div>
            ${agenda.length ? "" : `<div class="empty-agenda">
              <p>${(() => {
                const isPast = filter === "past" || (day ? day < today : currentMonth < today.slice(0, 7));
                if (day) return isPast ? "В этот день встреч не было." : "На этот день встреч пока нет.";
                return isPast ? "В этом месяце встреч не было." : "В этом месяце пока нет запланированных встреч.";
              })()}</p>
              ${(filter === "past" || (day ? day < today : currentMonth < today.slice(0, 7))) ? "" : `<a class="btn" href="./#account" data-action="propose"${day ? ` data-date="${day}"` : ""}>Предложить встречу</a>`}
            </div>`}
          </section>
          ${unscheduled.length ? `<section class="calendar-agenda"><h3>Без даты</h3>
            <div class="event-list">${unscheduled.map(event => card(event, eventURL(event))).join("")}</div>
          </section>` : ""}
        </div>
      </div>
    </section>`;
}

function renderDetail() {
  const event = legacy.find(item => item.id === eventId()) || catalog?.events?.[0];
  if (!event) {
    main.innerHTML = `<section class="event-detail">
      ${backLink("./", "На главную")}
      ${notice(message || "Загружаем встречу…")}
    </section>`;
    return;
  }
  const full = event.status === "open" && event.limit && event.going >= event.limit;
  const active = ["open", "search", "reschedule"].includes(event.status);
  const statusText = full ? "Мест нет, есть очередь" : (statuses[event.status] || "");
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
  const banner = event.status === "reschedule"
    ? notice("В прежнюю дату встреча не пройдёт. Участники и очередь сохранятся до новой даты.")
    : event.status === "search"
      ? notice("Встрече нужен новый хост. Запись на паузе, участники сохраняются.")
      : event.status === "cancelled"
        ? notice("Эта встреча отменена.")
        : "";
  main.innerHTML = `<section class="event-detail">
    ${backLink("./", "На главную")}
    <div class="detail-layout">
      <div class="detail-body">
        <p class="kind">${escape(kinds[event.kind] || "Встреча")}</p>
        <h1>${escape(title(event))}</h1>
        ${banner}
        ${event.description ? `<p class="detail-lead details">${escape(event.description)}</p>` : ""}
        ${specs.length ? `<dl class="detail-specs">${specs.map(([label, value]) =>
          `<div><dt>${escape(label)}</dt><dd class="details">${escape(value)}</dd></div>`).join("")}</dl>` : ""}
      </div>
      <aside class="detail-aside">
        ${statusText ? `<p class="aside-status${active ? " is-active" : ""}">${escape(statusText)}</p>` : ""}
        ${dateText ? `<div class="aside-block">
          <p class="aside-label">Когда</p>
          <p class="aside-value">${escape(dateText)}</p>
          ${event.ends && event.status !== "reschedule" ? `<p class="muted compact">До ${escape(formatDate(event.ends))}</p>` : ""}
        </div>` : ""}
        ${event.place ? `<div class="aside-block">
          <p class="aside-label">Где</p>
          <p class="aside-value">${escape(event.place)}</p>
        </div>` : ""}
        ${typeof event.going === "number" ? `<div class="aside-block">
          <p class="aside-label">Участники</p>
          <p class="aside-value">Пойдут: ${event.going}${event.limit ? ` из ${event.limit}` : ""}</p>
          ${event.maybe ? `<p class="muted compact">Возможно: ${event.maybe}</p>` : ""}
          ${event.limit ? `<div class="capacity-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>` : ""}
        </div>` : ""}
        ${active
          ? `<div class="aside-cta">${link(event.mini || group, event.mini ? "Открыть в Telegram" : "Чат сообщества", true)}
             <p class="muted compact">Запись, очередь и список участников доступны в мини-аппе Telegram.</p></div>`
          : event.status === "planned"
            ? `<div class="aside-cta">${link(group, "Чат сообщества", true)}
               <p class="muted compact">Точное место и время объявим в чате сообщества.</p></div>`
            : archiveLink ? `<div class="aside-cta">${archiveLink}</div>`
              : `<p class="muted compact">${event.status === "past" ? "Эта встреча уже прошла." : event.status === "cancelled" ? "Эта встреча отменена." : "Запись на эту встречу закрыта."}</p>`}
      </aside>
    </div>
  </section>`;
}

const parseLocal = value => value ? Math.floor(Date.parse(`${value}+03:00`) / 1000) : null;
const formatLocal = value => value ? new Date((value + 3 * 3600) * 1000).toISOString().slice(0, 16) : "";

function renderProposeForm() {
  const d = webDraft?.data || {};
  const isOwner = !!me?.roles?.owner;
  const chosenKind = webDraft?.kind || "meet";
  const startsVal = d.starts ? formatLocal(d.starts) : (proposeDate ? `${proposeDate}T14:00` : "");
  const endsVal = d.ends ? formatLocal(d.ends) : "";
  const disabled = busy ? " disabled" : "";
  return `<form id="web-propose-form" class="card stack account-grid" novalidate>
    <h2>Предложить встречу</h2>
    <p class="muted compact">${isOwner
      ? "Режим владельца: публикация сразу, без правила 48 часов и проверки."
      : 'Заявку нужно подать минимум за 48 часов до начала. После проверки она появится в календаре и в теме "Встречи".'}</p>
    ${isOwner ? `<label class="field"><span>Тип события</span>${customSelect({
      name: "kind",
      value: chosenKind,
      disabled: busy,
      options: [
        { value: "meet", label: "Встреча" },
        { value: "official", label: "Официальная сходка" }
      ]
    })}</label>` : ""}
    <label class="field"><span>Название</span><input name="title" maxlength="100" required value="${escape(d.title || "")}" placeholder="Например: Прогулка в Сокольниках"></label>
    <div class="form-row dates">
      <label class="field"><span>Начало</span>${customDateTimeInput({
        name: "starts",
        value: startsVal,
        min: "2026-01-01T00:00",
        max: "2099-12-31T23:59",
        required: true,
        disabled: busy
      })}</label>
      <label class="field"><span>Окончание</span>${customDateTimeInput({
        name: "ends",
        value: endsVal,
        min: "2026-01-01T00:00",
        max: "2099-12-31T23:59",
        anchorInput: "starts",
        disabled: busy
      })}</label>
    </div>
    <label class="field"><span>Место</span><input name="place" maxlength="180" required value="${escape(d.place || "")}" placeholder="Парк, ТЦ или метро (общественное место)"></label>
    <label class="field"><span>Описание</span><textarea name="description" maxlength="800" required placeholder="Чем займётесь, что взять с собой и где именно встречаетесь">${escape(d.description || "")}</textarea></label>
    <div class="form-row">
      <label class="field"><span>Возрастные условия</span><input name="age" maxlength="70" value="${escape(d.age || "")}" placeholder="Например: 14+"></label>
      <label class="field"><span>Примерные расходы на человека</span><input name="cost" maxlength="100" value="${escape(d.cost || "")}" placeholder="Кофе, билет или Бесплатно"></label>
    </div>
    <label class="field"><span>Другие условия</span><input name="conditions" maxlength="250" value="${escape(d.conditions || "")}" placeholder="Необязательно"></label>
    <label class="field"><span>Лимит мест</span><input name="limit" type="number" min="5" step="1" value="${escape(d.limit ?? "")}" placeholder="Без лимита"></label>
    <label class="check"><input type="checkbox" name="showHost" ${webDraft?.showHost ? "checked" : ""}><span>Показывать моё имя как хоста в публичной карточке</span></label>
    <div class="actions">
      ${isOwner ? `<button type="button" class="btn primary" data-action="web-owner-publish"${disabled}>Опубликовать сразу</button>` : ""}
      <button type="submit" class="btn${isOwner ? "" : " primary"}" data-submit="submit"${disabled}>Отправить на проверку</button>
      <button type="button" class="btn" data-action="web-draft"${disabled}>Сохранить черновик</button>
      <button type="button" class="btn secondary" data-action="web-cancel-form"${disabled}>Отмена</button>
    </div>
  </form>`;
}

function renderAccount() {
  const visiting = accessPage();
  const inbox = inboxPage();
  const pending = attempt();
  let content;
  if (inbox && session()) {
    content = inboxList(notifications, { loading: accountLoading });
  } else if (visiting && session()) {
    content = accessForm(access, { member: me?.member, loading: accountLoading });
  } else if (me && !visiting && !inbox) {
    const registrations = me.events.filter(event => event.registration);
    const applications = me.events.filter(event => event.roles?.author || event.roles?.host || event.roles?.helper);
    const row = event => card(event,
      ["open", "search", "reschedule", "cancelled", "started", "past"].includes(event.status) ? eventURL(event) : null,
      (event.registration ? `<p>${rsvp[event.registration]}${event.position ? ` · место ${event.position}` : ""}</p>` : "") +
      (event.reason ? notice(event.reason) : ""));
    const createUrl = me.mini
      ? `${me.mini}?startapp=create${proposeDate ? `_${proposeDate}` : ""}`
      : (catalog?.create || group);
    const proposeSection = proposeIntent && me.member ? renderProposeForm() : "";
    content = `<div class="profile-card">
        <div class="home-account-user">
          ${avatarMarkup(me, "lg")}
          <div class="profile-meta">
            <p class="profile-name">Вы вошли как <strong>${escape(me.name)}</strong></p>
            ${me.username ? `<p class="muted compact">@${escape(me.username)}</p>` : ""}
          </div>
        </div>
        ${button("logout", "Выйти", "secondary")}
      </div>
      ${me.member ? "" : notice("Чтобы записаться на встречу или предложить свою, вступите в Telegram-группу.") + `<div class="actions account-grid">${link("./#access", "Доступ на время поездки")}</div>`}
      ${proposeSection}
      <section class="section"><h2>Мои записи</h2><div class="event-list account-grid">${registrations.map(row).join("") || "<p class='muted'>Записей пока нет.</p>"}</div></section>
      <section class="section"><h2>Мои заявки и встречи</h2><div class="event-list account-grid">${applications.map(row).join("") || "<p class='muted'>Заявок пока нет.</p>"}</div>
      <div class="actions account-grid">${me.member && !proposeIntent ? button("open-web-form", "Предложить встречу", true) : ""}${me.mini ? link(me.mini, "Открыть мини-апп") : link(createUrl, "Открыть в Telegram")}</div></section>`;
  } else if (pending && safeAuthUrl(pending.url)) {
    content = `<div class="account-guest stack"><h2>Подтвердите в Telegram</h2><p>Сверьте код <strong>${escape(pending.code)}</strong> с сообщением от бота. После подтверждения вернитесь в эту вкладку.</p>
      ${notice(loginMessage)}
      <div class="actions"><a class="btn primary" href="${escape(safeAuthUrl(pending.url))}" target="_blank" rel="noopener noreferrer">Открыть Telegram</a>
        ${button("check-login", "Проверить вход")}
        ${button("abort", "Начать заново", "secondary")}</div></div>`;
  } else if (session()) {
    content = accountLoading
      ? `<p class="muted">Загружаем кабинет…</p>`
      : `<div class="actions">${button("retry", "Обновить")}${button("logout", "Выйти", "secondary")}</div>`;
  } else {
    content = `<div class="account-guest stack"><p>${inbox ? "Войдите через Telegram, чтобы увидеть уведомления о своих встречах и заявках." : visiting ? "Войдите через Telegram, чтобы привязать заявку к вашему аккаунту." : wantsAwardsReturn()
      ? "Войдите через Telegram, чтобы проголосовать в премии ХСМ'26. После подтверждения откроется бюллетень."
      : proposeIntent
        ? "Чтобы предложить свою встречу, войдите через Telegram. После подтверждения откроется форма заявки."
        : "Привяжите Telegram, чтобы увидеть свои записи, заявки и предлагать новые встречи."}</p>
      <div class="actions">${button("begin", "Войти через Telegram", true)}</div></div>`;
  }
  main.innerHTML = `<section class="section narrow${visiting ? " access-page" : ""}"><div class="section-head"><h1>${visiting ? accessTitle : inbox ? "Уведомления" : "Личный кабинет"}</h1></div>
    ${visiting ? `<p class="access-intro muted">${accessIntro}</p>` : ""}${notice(message)}${content}</section>`;
}

function renderRules() {
  const admins = [
    ["@qualbyy", "https://t.me/qualbyy"],
    ["@v3rnam", "https://t.me/v3rnam"],
    ["@VolkKomedian", "https://t.me/VolkKomedian"]
  ];
  main.innerHTML = `<section class="event-detail narrow">
    ${backLink("./", "На главную")}
    <h1>Правила и информация</h1>
    <p class="intro-subtitle">Как проходят встречи игроков Geometry Dash в Москве</p>
    <div class="rules-list">
      <section class="rules-block">
        <h2>На самой сходке</h2>
        <ul>
          <li>Уважайте личные границы других участников: не навязывайте общение, если человек не настроен.</li>
          <li>Приходите вовремя. Если опаздываете или планы поменялись, снимите запись или предупредите организатора.</li>
          <li>Ведите себя адекватно: никакой агрессии, дебоша и порчи имущества. За серьёзные нарушения следует бан без апелляции.</li>
          <li>В чате без NSFW, спама, флуда, политики, религии и несогласованной рекламы.</li>
        </ul>
      </section>
      <section class="rules-block">
        <h2>Как организовать свою встречу</h2>
        <ul>
          <li>Предложить встречу может любой участник хаба, быть админом или "старичком" не нужно.</li>
          <li>Заявку нужно подать на сайте или в мини-аппе минимум за 48 часов до начала. После проверки анонс появится в календаре и в теме "Встречи".</li>
          <li>Если планы поменялись, организатор может передать встречу другому участнику с его согласия или перенести дату.</li>
        </ul>
        <div class="actions">
          <a class="btn primary" href="./#account" data-action="propose">Предложить встречу</a>
          ${link(group, "Чат сообщества")}
        </div>
      </section>
      <section class="rules-block">
        <h2>Администраторы сообщества</h2>
        <div class="admin-links">${admins.map(([tag, url]) => `<a class="btn secondary" href="${url}" target="_blank" rel="noopener noreferrer">${tag}</a>`).join("")}</div>
      </section>
    </div>
  </section>`;
}

function renderHeader() {
  for (const item of document.querySelectorAll(".header nav a")) {
    if (item.hash === "#inbox") continue;
    const isAccount = item.hash === "#account";
    if (!rulesPage() && !awardsPage() && !accessPage() && !inboxPage() && (isAccount ? accountPage() : !accountPage())) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
    if (isAccount) {
      if (me) {
        const label = me.username ? `@${me.username}` : me.name;
        item.classList.add("nav-profile");
        const profile = `<span>${escape(label)}</span>${avatarMarkup(me, "sm")}`;
        if (item.innerHTML !== profile) item.innerHTML = profile;
      } else {
        item.classList.remove("nav-profile");
        item.textContent = "Кабинет";
      }
    }
  }
  updateInboxIcon(me?.notificationCount, inboxPage());
}

function render() {
  renderHeader();
  const nextView = rulesPage() ? "rules" : awardsPage() ? "awards" : accountPage() ? location.hash : eventId() ? "detail" : "calendar";
  const animate = lastView !== "" && lastView !== nextView;
  lastView = nextView;
  if (nextView === "rules") renderRules();
  else if (nextView === "awards") mountAwards(main, {
    back: "./",
    getSession: session,
    login: "./#account",
    group,
    initialMode: location.hash === "#awards/edit" ? "edit" : "",
    onLogin: () => setAwardsReturn(true),
    onUnauthorized: () => {
      clearSession();
      saveProfile(null);
      renderHeader();
    }
  });
  else if (accountPage()) renderAccount();
  else if (nextView === "detail") renderDetail();
  else renderCalendar();
  if (animate) {
    if (main.classList.contains("view-enter")) {
      main.classList.remove("view-enter");
      void main.offsetWidth;
    }
    main.classList.add("view-enter");
  }
}

main.addEventListener("animationend", event => {
  if (event.target === main && event.animationName === "viewIn") main.classList.remove("view-enter");
});

async function poll() {
  if (polling || cancellingLogin) return;
  clearTimeout(pollTimer);
  const pending = attempt();
  if (!accountPage() || !pending) return;
  polling = true;
  try {
    const result = await api("claim", loginRequest(pending));
    if (cancellingLogin || attempt()?.challenge !== pending.challenge) return;
    if (result.session) {
      saveSession(result.session);
      sessionStorage.removeItem(attemptKey);
      if (wantsAwardsReturn()) {
        setAwardsReturn(false);
        location.hash = "#awards";
        return;
      }
      if (accountPage()) await load();
    } else if (loginMessage) {
      loginMessage = "";
      if (accountPage()) render();
    }
  } catch (error) {
    if (cancellingLogin || attempt()?.challenge !== pending.challenge) return;
    if (error.status === 401 || (pending.retryUntil && Date.now() >= pending.retryUntil)) {
      sessionStorage.removeItem(attemptKey);
      loginMessage = "";
      message = error.status === 401 ? error.message : "Не удалось завершить вход. Начните заново, когда появится связь.";
      if (accountPage()) {
        render();
      }
    } else if (!loginMessage) {
      loginMessage = "Пока не удаётся проверить вход. Сайт повторит запрос. Можно нажать «Проверить вход».";
      if (accountPage()) render();
    }
  } finally {
    polling = false;
    if (!cancellingLogin && accountPage() && !document.hidden && attempt()) pollTimer = setTimeout(poll, loginMessage ? 5000 : 2500);
  }
}

async function load(quiet = false) {
  if (quiet && awardsPage()) return;
  const run = ++generation;
  const account = accountPage();
  const visiting = accessPage();
  const inbox = inboxPage();
  const rules = rulesPage();
  if (!quiet) {
    message = "";
    render();
  }
  const localEvent = eventId() && legacy.find(item => item.id === eventId());
  if (rules || awardsPage() || (localEvent && !account)) {
    if (session() && !me) {
      api("me", { session: session() }).then(profile => {
        if (run !== generation) return;
        saveProfile(profile);
        renderHeader();
      }).catch(err => {
        if (run === generation && err?.status === 401) {
          clearSession();
          saveProfile(null);
          renderHeader();
        }
      });
    }
    return;
  }
  if (account && session()) {
    accountLoading = true;
    if (!quiet && !me) render();
  }
  try {
    const [result, visitStatus, mailbox] = await Promise.all([
      account ? (session() ? api("me", { session: session() }) : null) : api("calendar", { id: eventId() }),
      visiting && session() ? api("visit", { session: session() }) : null,
      inbox && session() ? api("inbox", { session: session() }) : null
    ]);
    if (run !== generation) return;
    if (account) {
      accountLoading = false;
      saveProfile(result);
      access = visitStatus;
      notifications = mailbox?.items;
    } else {
      const unchanged = quiet && catalog?.awardsStage === result.awardsStage && JSON.stringify(catalog?.events) === JSON.stringify(result.events);
      catalog = result;
      if (session()) {
        api("me", { session: session() }).then(profile => {
          if (run !== generation) return;
          if (JSON.stringify(me) !== JSON.stringify(profile)) {
            saveProfile(profile);
            renderHeader();
          }
        }).catch(err => {
          if (run === generation && err?.status === 401) {
            clearSession();
            saveProfile(null);
            renderHeader();
          }
        });
      }
      if (unchanged) return;
    }
    message = "";
  } catch (error) {
    if (run !== generation || quiet) return;
    if (account) accountLoading = false;
    if (account && error.status === 401) {
      clearSession();
      saveProfile(null);
    }
    message = error.message;
  }
  render();
  if (account) void poll();
}

main.addEventListener("click", async event => {
  const control = event.target.closest("[data-action]");
  if (!control || busy) return;
  const { action } = control.dataset;
  if (action === "check-login") {
    void poll();
    return;
  }
  if (action === "open-web-form") {
    proposeIntent = true;
    proposeDate = "";
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (action === "web-cancel-form") {
    proposeIntent = false;
    proposeDate = "";
    webDraft = null;
    message = "";
    render();
    return;
  }
  if (action === "web-owner-publish") {
    const form = main.querySelector("#web-propose-form");
    if (form) void submitWebForm(form, "ownerPublish");
    return;
  }
  if (action === "web-draft") {
    const form = main.querySelector("#web-propose-form");
    if (form) void submitWebForm(form, "draft");
    return;
  }
  if (action === "propose") {
    event.preventDefault();
    proposeIntent = true;
    proposeDate = control.dataset.date || "";
    if (location.hash === "#account") render();
    else location.hash = "#account";
    window.scrollTo(0, 0);
    return;
  }
  if (action.startsWith("filter:")) {
    const next = action.slice(7);
    filter = next === "past" && filter === "past" ? "all" : next;
    month = "";
    day = "";
    render();
    main.querySelector(`[data-action="${action}"]`)?.focus();
    return;
  }
  if (action.startsWith("month:") || action.startsWith("day:") || action === "calendar-reset") {
    const currentMonth = main.querySelector(".month-panel").dataset.month;
    if (action.startsWith("month:")) {
      const delta = Number(action.slice(6));
      const date = monthDate(currentMonth);
      date.setUTCMonth(date.getUTCMonth() + delta);
      month = date.toISOString().slice(0, 7);
      day = "";
      monthDir = delta;
    } else {
      month = currentMonth;
      const chosen = action === "calendar-reset" ? "" : action.slice(4);
      day = day === chosen ? "" : chosen;
      monthDir = 0;
    }
    render();
    monthDir = 0;
    const target = main.querySelector(`[data-action="${action}"]`) || main.querySelector(".calendar-day.has-event");
    target?.focus({ preventScroll: true });
    return;
  }
  busy = true;
  control.disabled = true;
  let telegramTab;
  try {
    if (action === "begin") {
      telegramTab = window.open("about:blank", "_blank");
      if (telegramTab) {
        telegramTab.opener = null;
        telegramTab.document.title = "Вход через Telegram";
        telegramTab.document.body.textContent = "Открываем Telegram…";
      }
      const proof = random();
      const response = await api("begin", { data: { proof } });
      const authUrl = safeAuthUrl(response.url);
      if (!authUrl) throw new Error("Некорректная ссылка входа.");
      sessionStorage.setItem(attemptKey, JSON.stringify({ ...response, url: authUrl, proof, retryUntil: Date.now() + 600000 }));
      message = "";
      loginMessage = "";
      render();
      if (telegramTab && !telegramTab.closed) telegramTab.location.replace(authUrl);
      void poll();
    } else if (action === "abort") {
      cancellingLogin = true;
      clearTimeout(pollTimer);
      const pending = attempt();
      if (pending) await api("cancelLogin", loginRequest(pending));
      sessionStorage.removeItem(attemptKey);
      loginMessage = "";
      message = "";
    } else if (action === "logout") {
      try { await api("logout", { data: {}, session: session() }); }
      catch (error) { if (error.status !== 401) throw error; }
      clearSession();
      me = null;
      message = "Вы вышли из личного кабинета.";
    } else if (action === "retry") {
      await load();
      return;
    } else if (action === "read-inbox") {
      const data = { ids: notifications.filter(item => item.unread).map(item => item.id) };
      const mailbox = await api("inbox", { session: session(), data });
      notifications = mailbox.items;
      if (me) saveProfile({ ...me, notificationCount: notifications.filter(item => item.unread).length });
    }
  } catch (error) {
    if (telegramTab && !telegramTab.closed) telegramTab.close();
    message = action === "abort" ? "Не удалось отменить вход. Проверьте связь и попробуйте ещё раз." : error.message;
  } finally {
    cancellingLogin = false;
    busy = false;
    render();
    if (action === "abort" && attempt() && !polling) pollTimer = setTimeout(poll, 2500);
  }
});

async function submitWebForm(form, mode) {
  if (busy) return;
  const shouldSubmit = mode === "submit" || mode === "ownerPublish";
  const raw = Object.fromEntries(new FormData(form));
  const cleaned = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
  const data = {
    title: cleaned.title || "",
    starts: parseLocal(cleaned.starts),
    ends: parseLocal(cleaned.ends),
    place: cleaned.place || "",
    description: cleaned.description || "",
    age: cleaned.age || "",
    cost: cleaned.cost || "",
    conditions: cleaned.conditions || "",
    limit: cleaned.limit ? Number(cleaned.limit) : null
  };
  const payload = { showHost: cleaned.showHost === "on", kind: cleaned.kind === "official" ? "official" : "meet", data };
  webDraft = payload;
  const customCheck = validateCustomControls(form, { focus: false, onlyRequired: false });
  if (shouldSubmit && (!["title", "starts", "place", "description"].every(k => data[k]) || !customCheck.valid)) {
    message = ["title", "starts", "place", "description"].every(k => data[k]) ? customCheck.message : "Укажите название, дату начала, место и описание.";
    render();
    const nextForm = main.querySelector("#web-propose-form");
    const nextCheck = validateCustomControls(nextForm, { focus: false });
    const missingField = ["title", "starts", "place", "description"].find(k => !data[k]);
    if (missingField === "starts" || !nextCheck.valid) {
      nextCheck.firstInvalid?.focus();
    } else if (missingField) {
      nextForm?.elements?.[missingField]?.focus();
    } else {
      window.scrollTo(0, 0);
    }
    return;
  }
  if (data.ends && data.starts && data.ends <= data.starts) {
    message = "Время окончания должно быть позже начала.";
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (data.limit !== null && (!Number.isInteger(data.limit) || data.limit < 5)) {
    message = "Лимит мест должен быть целым числом от 5.";
    render();
    window.scrollTo(0, 0);
    return;
  }
  busy = true;
  message = "";
  render();
  try {
    if (mode === "ownerPublish") {
      await api("action", { session: session(), data: { action: "ownerPublish", ...payload } });
    } else {
      const saved = await api("action", { session: session(), data: { action: "draft", ...payload } });
      if (mode === "submit") {
        await api("action", { session: session(), data: { action: "submit", id: saved.id, version: saved.version } });
      }
    }
    proposeIntent = false;
    proposeDate = "";
    webDraft = null;
    const fresh = await api("me", { session: session() });
    saveProfile(fresh);
    message = mode === "ownerPublish" ? "Встреча опубликована сразу." : mode === "submit" ? "Заявка отправлена на проверку." : "Черновик сохранён.";
  } catch (error) {
    if (error.status === 401) {
      clearSession();
      saveProfile(null);
    }
    message = error.message;
  } finally {
    busy = false;
    render();
    window.scrollTo(0, 0);
  }
}

main.addEventListener("submit", event => {
  if (event.target.id !== "web-propose-form") return;
  event.preventDefault();
  void submitWebForm(event.target, "submit");
});

let touchStartX = 0;
let touchStartY = 0;
main.addEventListener("touchstart", event => {
  if (!event.target.closest(".month-panel") || event.touches.length !== 1) return;
  touchStartX = event.touches[0].clientX;
  touchStartY = event.touches[0].clientY;
}, { passive: true });
main.addEventListener("touchend", event => {
  if (!touchStartX || !event.target.closest(".month-panel") || !event.changedTouches.length) return;
  const dx = event.changedTouches[0].clientX - touchStartX;
  const dy = event.changedTouches[0].clientY - touchStartY;
  touchStartX = 0;
  touchStartY = 0;
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
  const panel = main.querySelector(".month-panel");
  if (!panel) return;
  const delta = dx < 0 ? 1 : -1;
  const date = monthDate(panel.dataset.month);
  date.setUTCMonth(date.getUTCMonth() + delta);
  month = date.toISOString().slice(0, 7);
  day = "";
  monthDir = delta;
  render();
  monthDir = 0;
}, { passive: true });

function changeRoute() {
  if (renderedUrl === location.href) return;
  if (new URL(renderedUrl).search !== location.search) {
    catalog = undefined;
    filter = "all";
    month = "";
    day = "";
  }
  renderedUrl = location.href;
  clearTimeout(pollTimer);
  if (location.hash !== "#account") {
    proposeIntent = false;
    proposeDate = "";
    if (!awardsPage()) setAwardsReturn(false);
  }
  if (rulesPage() || awardsPage() || accountPage() || !location.hash) window.scrollTo(0, 0);
  void load();
  if (awardsPage()) main.querySelector("h1")?.focus({ preventScroll: true });
}

window.addEventListener("hashchange", changeRoute);
window.addEventListener("popstate", changeRoute);
document.addEventListener("click", event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const anchor = event.target.closest('a[href="./"]');
  if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
  event.preventDefault();
  if (anchor.href === location.href) {
    window.scrollTo(0, 0);
    return;
  }
  history.pushState(null, "", anchor.href);
  changeRoute();
});
function resumeLogin() {
  if (!document.hidden && accountPage() && attempt()) void poll();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden || main.querySelector("[data-access-form], #web-propose-form")) return;
  if (accountPage() && attempt()) resumeLogin();
  else void load(!accountPage());
});
window.addEventListener("focus", resumeLogin);
window.addEventListener("pageshow", resumeLogin);
window.addEventListener("online", resumeLogin);
setInterval(() => { if (!document.hidden && !accountPage()) void load(true); }, 30000);

if (new URLSearchParams(location.search).has("status")) location.replace(`./meetup.html${location.search}${location.hash}`);
else {
  bindBugReport({ getSession: session, source: "site" });
  bindAccessForm(main, session, result => { access = result; render(); });
  void load();
}
