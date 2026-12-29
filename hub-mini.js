import { accessForm, accessIntro, accessTitle, api, awardsBanner, backLink, bindAccessForm, bindBugReport, button, card, counts, customDateTimeInput, customSelect, detailInfo, dialog, escape, formatDate, inboxList, legacyEvents, link, main, mountAwards, notice, rsvp, statuses, title, updateInboxIcon, validateCustomControls } from "./hub-ui.js?v=20261229-5";

const telegram = window.Telegram?.WebApp;
const group = "https://t.me/mskmeethub";
const legacy = legacyEvents(MEETUP_DATA);
const guid = /^[a-f0-9-]{36}$/;
const navigation = document.querySelector("#mini-nav");
const start = telegram?.initDataUnsafe?.start_param || new URLSearchParams(location.search).get("tgWebAppStartParam");
const hostPrompt = /^(yes|no)_([0-9a-f-]{36})_(\d+)$/.exec(start || "");
const inviteLink = /^i([0-9a-f-]{36})$/.exec(start || "");
const createDate = /^create_(\d{4}-\d{2}-\d{2})$/.exec(start || "");
const fromLink = start === "awards_live" ? "awards/live" : start === "awards_edit" ? "awards/edit" : start === "awards" ? "awards" : start === "visit" ? "access" : (start === "create" || createDate) ? "form" : hostPrompt ? `event/${hostPrompt[2]}`
  : inviteLink ? `invite/${inviteLink[1]}` : guid.test(start || "") ? `event/${start}` : "";
const labels = {
  title: "Название", starts: "Начало", ends: "Окончание", place: "Место", description: "Описание",
  age: "Возрастные условия", cost: "Примерные расходы", conditions: "Другие условия", limit: "Лимит мест"
};
const fieldHelp = {
  title: "Короткое понятное название встречи для афиши и календаря, например \"Прогулка в Сокольниках\".",
  starts: "Дата и время сбора по Москве. Новую встречу можно подать минимум за 48 часов до начала.",
  ends: "Примерное время окончания, если известно. Поле можно оставить пустым.",
  place: "Общественное место сбора: парк, ТЦ, станция метро или антикафе. Частные адреса не публикуются.",
  description: "Чем планируете заняться, что взять с собой и как вас найти на месте.",
  age: "Рекомендуемый возраст участников, например \"14+\" или \"Без ограничений\". После первых записей ужесточить возраст нельзя.",
  cost: "Сколько примерно понадобится одному участнику: вход в антикафе, кофе, проезд или \"Бесплатно\".",
  conditions: "Особые требования, если есть: сменная обувь, зарядка или ноутбук.",
  limit: "Максимум участников (от 5). Когда места закончатся, откроется очередь. Оставьте пустым, если без лимита.",
  showHost: "Если включить, ваше имя из Telegram будет видно в публичной карточке встречи на сайте и в мини-аппе."
};
const fieldPlaceholders = {
  title: "Например: Прогулка в Сокольниках",
  place: "Парк, ТЦ или метро (общественное место)",
  description: "Чем займётесь, что взять с собой и где именно встречаетесь",
  age: "Например: 14+",
  cost: "Кофе, билет или Бесплатно",
  conditions: "Необязательно",
  limit: "Без лимита"
};
let session;
let me;
let catalog;
let event;
let admin;
let message = "";
let people;
let formRecovery;
let preview;
let forceFreshForm = false;
let loading = true;
let inFlight = false;
let generation = 0;
let hostPromptShown = false;
let lastTab = "events";
let access;
let notifications;

const page = () => (location.hash.slice(1) || fromLink || "events").split("/");
const eventPath = item => `#event/${item.id}`;
const apiGet = (route, id, query) => api(route, { session, id, query });
const apiPost = (route, data) => api(route, { session, data });
const go = section => { location.hash = section; };
const hasMember = () => me?.member === true;
const line = () => notice(message);
const heading = (text, extra = "") => `<div class="intro"><h1>${escape(text)}</h1>${extra}</div>`;
const linkToGroup = () => link(catalog?.group || group, "Открыть группу");
const isFinal = item => ["started", "past", "cancelled"].includes(item.status);

function formatLocal(value) {
  if (!value) return "";
  const date = new Date((value + 3 * 3600) * 1000);
  return date.toISOString().slice(0, 16);
}

function parseLocal(value) {
  if (!value) return null;
  return Math.floor(Date.parse(`${value}+03:00`) / 1000);
}

function updateNav(section) {
  if (["events", "mine", "settings", "manage"].includes(section)) lastTab = section;
  const key = ["form", "profile"].includes(section) ? (lastTab === "manage" ? "manage" : "mine")
    : ["event", "invite", "access", "inbox", "awards"].includes(section) ? lastTab : section;
  for (const item of navigation.querySelectorAll("a")) {
    if (item.hash === `#${key}`) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
    if (item.hash === "#manage") item.hidden = !me?.roles?.mod;
  }
  if (telegram?.isVersionAtLeast?.("6.1")) {
    if (section === "events") telegram.BackButton.hide();
    else telegram.BackButton.show();
  }
  updateInboxIcon(me?.notificationCount, section === "inbox");
}

function memberNotice() {
  if (!telegram?.initData) return notice("Откройте мини-апп из Telegram, чтобы записаться или предложить встречу.");
  if (!me) return "";
  if (!hasMember()) return notice("Чтобы записаться на встречу или предложить свою, вступите в группу.") +
    `<div class="actions">${linkToGroup()}${catalog?.temporaryAccess ? link("#access", "Доступ на время поездки") : ""}</div>`;
  return "";
}

function eventsPage() {
  const events = [...(catalog?.events || []), ...legacy].filter(item => !isFinal(item)).sort((a, b) =>
    (a.status === "reschedule" ? Infinity : a.starts || Infinity) - (b.status === "reschedule" ? Infinity : b.starts || Infinity));
  main.innerHTML = heading("События", hasMember() ? '<a class="btn primary" href="#form">Предложить встречу</a>' : "") +
    awardsBanner("#awards", catalog?.awardsStage) + line() + memberNotice() + `<div class="event-list">
    ${events.map(item => card(item, item.href || eventPath(item))).join("")}
    ${events.length || loading ? "" : "<p class='muted'>Анонсов новых встреч пока нет.</p>"}
    <div class="actions">${button("open-site", "Афиша встреч и сходок")}</div></div>`;
}

function minePage() {
  const mine = me?.events || [];
  const groups = [
    ["Мои записи", mine.filter(item => item.registration)],
    ["Черновики и заявки", mine.filter(item => (item.roles?.author || item.roles?.host) && ["draft", "pending", "changes", "expired", "rejected"].includes(item.status))],
    ["Я организую", mine.filter(item => (item.roles?.host || item.roles?.helper) && !["draft", "pending", "changes", "expired", "rejected"].includes(item.status))],
    ["Приглашения", mine.filter(item => item.invitations?.some(invite => invite.mine))]
  ];
  main.innerHTML = heading("Мои встречи", hasMember() ? '<a class="btn primary" href="#form">Предложить встречу</a>' : "") +
    line() + memberNotice() + groups.map(([name, entries]) => `<section class="section">
      <div class="section-head"><h2>${name}</h2></div>
      <div class="event-list">${entries.map(item => card(item,
        ["draft", "expired", "changes"].includes(item.status) ? `#form/${item.id}` : eventPath(item),
        item.registration ? `<p>${rsvp[item.registration]}${item.position ? ` · место ${item.position}` : ""}</p>` : ""
      )).join("") || "<p class='muted'>Пока пусто.</p>"}</div>
    </section>`).join("");
}

function settingsPage() {
  main.innerHTML = heading("Настройки") + line() + memberNotice() + (me ? `<div class="stack">
    <div class="card stack"><h2>Напоминания</h2>
      <p>Бот напомнит за сутки и за 5 часов, если вы записались или выбрали "Возможно". Чтобы сообщения доходили, откройте ЛС бота.</p>
      <label class="check"><input type="checkbox" id="reminders" ${me.reminders ? "checked" : ""} ${hasMember() ? "" : "disabled"}><span>Напоминания о встречах</span></label>
      <p class="muted">Сообщения об изменении даты, отмене и очереди приходят отдельно.</p>
    </div>
    <div class="card stack"><h2>Мой код</h2><p>Передайте его хосту, если он хочет пригласить вас в организаторы.</p>
      <p><strong>${escape(me.code)}</strong></p><div class="actions">${button("copy-code", "Скопировать код")}</div>
    </div>
  </div>` : "") + `<div class="beta-inline"><button type="button" class="btn text" data-action="bug-report">Сообщить об ошибке</button></div>`;
}

function accessPage() {
  const content = !telegram?.initData
    ? `<div class="actions">${link("https://t.me/mskmeethub_bot/meets?startapp=visit", "Открыть в Telegram", true)}</div>`
    : accessForm(access, { member: hasMember() });
  main.innerHTML = heading(accessTitle) + `<p class="access-intro muted">${accessIntro}</p>` +
    (loading ? "" : line()) + content;
}

function registration(item) {
  if (!hasMember() || typeof item.going !== "number") return "";
  const open = item.status === "open";
  const full = item.limit && item.going >= item.limit && item.registration !== "going";
  const chosen = item.registration;
  const remove = chosen && button("rsvp-none", chosen === "queue" ? "Выйти из очереди" : "Снять запись", "text danger");
  const answer = (id, label, active = false) => chosen === id
    ? `<span class="answer-current" aria-current="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>${label}</span></span>`
    : button(`rsvp-${id}`, label, active ? "primary" : "secondary");
  const answers = full ? answer("queue", chosen === "queue" ? "В очереди" : "Встать в очередь", true) : answer("going", "Пойду", true);
  const peopleCount = item.going + item.maybe;
  return `<section class="detail-section participation">
    <div class="detail-section-head"><h2>Участие</h2>
      ${chosen || full ? `<p class="participation-state">${chosen ? rsvp[chosen] : "Все места заняты"}${item.position ? ` · место ${item.position}` : ""}</p>` : ""}
    </div>
    ${open ? `<div class="answer-row">${answers}${answer("maybe", "Возможно")}</div>` : ""}
    ${open ? `<p class="muted compact privacy-note">Имя увидят участники группы в мини-аппе.${item.roles?.host || item.roles?.helper
      ? " Организаторы тоже записываются отдельно." : ""}</p>` : ""}
    <div class="detail-rows">
      <button type="button" class="action-row disclosure" data-action="people" aria-expanded="${!!people}" aria-controls="people-list">
        <span>Участники</span><span class="row-value">${peopleCount}</span><span class="chevron" aria-hidden="true"></span>
      </button>
      <div id="people-list" class="people-list" ${people ? "" : "hidden"}>
        ${people?.items.map(person => `<p><span>${escape(person.name)}</span><span>${person.state === "going" ? "Пойдёт" : "Возможно"}</span></p>`).join("") || "<p>Список пока пуст.</p>"}
        ${people && people.next !== null ? button("people-next", "Показать ещё", "text") : ""}
      </div>
    </div>
    ${remove ? `<div class="detail-end">${remove}</div>` : ""}
  </section>`;
}

function invitations(item) {
  if (!item.invitations?.length) return "";
  const options = { helper: "Соорганизатор", host: "Хост", official: "Хост официальной сходки" };
  return `<div class="card stack"><h2>Приглашения</h2>
    ${item.invitations.map(invite => `<div class="stack"><p>${escape(options[invite.kind])}${invite.mine ? "" : ` · ${escape(invite.name || invite.to)}`}</p>
      <p class="muted compact">Дата встречи ${escape(formatDate(invite.starts))}. Ответ до ${escape(formatDate(invite.expires))}.</p>
      ${invite.mine ? `<p>${invite.kind === "helper" ? "Вы сможете предложить правки встречи." : "Вы берёте ответственность за проведение на указанную дату."}</p>
      <div class="actions">${button(`accept:${invite.id}`, invite.kind === "helper" ? "Принять" : "Беру на себя", true)}
      ${button(`decline:${invite.id}`, "Отказаться")}</div>` : `<div class="actions">${button(`revoke:${invite.id}`, "Отозвать")}${button(`copy-invite:${invite.id}`, "Скопировать ссылку")}</div>`}
    </div>`).join("")}
  </div>`;
}

function organizers(item) {
  const role = item.roles || {};
  if (!role.host && !role.helper && !role.mod) return "";
  const open = ["open", "search"].includes(item.status);
  const movable = item.status === "reschedule";
  if (!open && !movable) return "";
  const own = role.host || role.mod;
  const canInviteHost = own && (open || item.edit?.state === "pending");
  const changeLabel = movable ? "Предложить новую дату" : "Предложить правки";
  const row = (action, label) => `<button type="button" class="action-row" data-action="${action}">${label}<span class="chevron" aria-hidden="true"></span></button>`;
  return `<section class="detail-section organization">
    <div class="detail-section-head"><h2>Организация</h2></div>
    ${open && own ? `<div class="host-check">
      ${item.hostDecision === "yes" ? '<h3>Хост подтвердил встречу</h3>'
        : `<h3>${item.status === "search" ? "Нужен новый хост" : "Проведёте встречу?"}</h3>`}
      <div class="host-actions">
        ${item.hostDecision === "yes" ? "" : button("hostYes", role.host ? "Да, проведу" : "Зафиксировать ответ", "secondary")}
        ${role.host && item.status !== "search" ? button("hostNo", "Не смогу провести", "text danger") : ""}
      </div>
    </div>` : ""}
    ${item.helpers?.length || (role.host && open) || canInviteHost || role.helper ? `<div class="org-group">
      <h3>Команда</h3>
      ${item.helpers?.length ? `<ul class="team-list">${item.helpers.map(helper => `<li><span>${escape(helper.name || helper.id)}</span>
        ${role.host ? button(`remove-helper:${helper.id}`, "Снять роль", "text") : ""}</li>`).join("")}</ul>` : ""}
      <div class="detail-rows">
        ${role.host && open ? row("invite:helper", "Пригласить соорганизатора") : ""}
        ${canInviteHost ? row("invite:host", "Пригласить нового хоста") : ""}
        ${role.helper ? row("helper-privacy", item.showHelper ? "Скрыть моё имя из афиши" : "Показывать моё имя в афише") +
          row(`remove-helper:${me.code}`, "Отказаться от роли") : ""}
      </div>
    </div>` : ""}
    <div class="org-group">
      <h3>Изменения</h3>
      ${item.edit ? `<p class="muted compact">Правка · ${escape(item.edit.state === "pending" ? "На проверке" : statuses[item.edit.state])}</p>${notice(item.edit.reason)}` : ""}
      <div class="detail-rows">
        <a class="action-row" href="#form/${item.id}">${changeLabel}<span class="chevron" aria-hidden="true"></span></a>
        ${role.host && item.edit?.state === "pending" && item.edit.data.starts !== item.starts && !item.edit.hostConsent ?
          row("dateConsent", "Согласен на новую дату") : ""}
      </div>
    </div>
    ${own ? `<div class="detail-end">${button("cancel", "Отменить встречу", "text danger")}</div>` : ""}
  </section>`;
}

function displayValue(key, value) {
  if (value === null || value === "" || value === undefined) return "Пусто";
  if (key === "starts" || key === "ends") return formatDate(value);
  return value;
}

function moderation(item) {
  if (!item.roles?.mod) return "";
  const pending = item.status === "pending";
  const edit = item.edit?.state === "pending" && !isFinal(item);
  const remaining = Math.max(0, Math.floor(((edit ? item.edit.data.starts : item.starts) - (admin?.now || Math.floor(Date.now() / 1000))) / 3600));
  const difference = edit ? Object.entries(labels).filter(([key]) => item[key] !== item.edit.data[key]).map(([key, label]) =>
    `<p class="details"><strong>${label}</strong><br>Было: ${escape(displayValue(key, item[key]))}<br>Стало: ${escape(displayValue(key, item.edit.data[key]))}</p>`
  ).join("") : "";
  const delivery = { idle: "не запрошено", pending: "ожидает отправки", sending: "отправляется", sent: "отправлено", failed: "ошибка", uncertain: "нужна сверка", skipped: "отменено" };
  return `<div class="card stack"><h2>Управление</h2>
    ${pending || edit ? `<p>До старта около ${remaining} ч.</p>${difference}
      <div class="actions">${button(`moderate:approve:${edit ? "edit" : "new"}`, "Одобрить", true)}
      ${button(`moderate:changes:${edit ? "edit" : "new"}`, "Запросить уточнение")}
      ${button(`moderate:reject:${edit ? "edit" : "new"}`, "Отклонить")}</div>` : ""}
    ${item.roles.owner ? `<div class="actions">
      <a class="btn" href="#form/${item.id}">Редактировать сразу</a>
      ${button("owner-kind", item.kind === "official" ? "Сделать встречей" : "Сделать сходкой")}
      ${button("owner-delete", "Удалить навсегда", "text danger")}</div>` : ""}
    ${item.roles.owner && item.status === "open" && item.kind === "meet" ? `<p>${counts(item)}</p><div class="actions">
      ${button("official", "Повысить до сходки", true)}
      ${button("invite:official", "Назначить хоста сходки")}
      ${item.threshold === "pending" ? button("dismiss", "Закрыть предложение") : ""}</div>` : ""}
    ${item.roles.owner && item.kind === "official" && item.status === "open" && item.newsDestination && item.delivery?.find(post => post.channel === "news")?.status === "idle"
      ? `<div class="actions">${button("news", "Предпросмотр новости")}</div>` : ""}
    ${["open", "search", "reschedule", "started", "past", "cancelled"].includes(item.status) ? (item.delivery || []).map(post =>
      `<p class="compact"><strong>${{ announcement: 'Тема "Встречи"', news: "Новости", host: "Запрос хосту" }[post.channel]}</strong> · ${delivery[post.status] || ""}
        ${post.error ? `<br>${escape(post.error)}` : ""}</p>
        ${["failed", "uncertain", "skipped"].includes(post.status) && (post.channel === "announcement" || (post.channel === "news" && item.roles.owner))
          ? `<div class="actions">${button(`repair:${post.channel}`, "Сверить отправку")}</div>` : ""}`
    ).join("") : ""}
  </div>`;
}

function eventPage() {
  const backLabels = { events: "К событиям", mine: "К моим встречам", manage: "В управление" };
  const backTarget = ["events", "mine", "manage"].includes(lastTab) ? lastTab : "events";
  main.innerHTML = `<section class="event-detail">${backLink(`#${backTarget}`, backLabels[backTarget])}${line()}
    ${event ? detailInfo(event) + notice(event.reason) + memberNotice() +
      (event.status === "planned" ? `<div class="actions">${linkToGroup()}</div>` : "") +
      (event.invitations ? invitations(event) : "") + registration(event) + organizers(event) + moderation(event) +
      (event.roles?.author && ["draft", "expired", "changes", "rejected"].includes(event.status) ?
        `<div class="actions"><a class="btn primary" href="#form/${event.id}">${event.status === "rejected" ? "Скопировать заявку" : "Продолжить заявку"}</a></div>` : "") : ""}
  </section>`;
}

function managePage() {
  const entries = admin?.events || [];
  const sections = [
    ["На проверке", entries.filter(item => item.status === "pending" || item.edit?.state === "pending")],
    ["Активные", entries.filter(item => ["open", "search", "reschedule", "started"].includes(item.status))],
    ["Завершённые", entries.filter(item => ["expired", "past", "cancelled"].includes(item.status))]
  ];
  const awardsManage = me?.roles?.owner ? `<section class="section"><div class="section-head"><h2>Премия ХСМ'26</h2></div><div class="detail-rows">
    <a class="action-row" href="#awards/live"><span>Ход голосования (Live)</span><span class="chevron" aria-hidden="true"></span></a>
    <a class="action-row" href="#awards/edit"><span>Редактор номинаций и кандидатов</span><span class="chevron" aria-hidden="true"></span></a>
  </div></section>` : "";
  main.innerHTML = heading("Управление") + line() + awardsManage + sections.map(([label, items]) =>
    `<section class="section"><div class="section-head"><h2>${label}</h2></div><div class="event-list">
    ${items.map(item => card(item, eventPath(item), item.threshold === "pending" ? notice("Можно рассмотреть статус сходки.") : "")).join("") || "<p class='muted'>Пока пусто.</p>"}
    </div></section>`).join("");
}

function helpButton(key) {
  const label = labels[key] || "Показ имени хоста";
  return fieldHelp[key] ? `<button type="button" class="help-chip" data-help="${escape(key)}" aria-expanded="false" aria-label="Подсказка: ${escape(label)}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></button>` : "";
}

function field(key, kind = "text", options = "") {
  const defaultStarts = key === "starts" && !event && createDate ? parseLocal(`${createDate[1]}T14:00`) : null;
  const edited = formRecovery?.data;
  const value = edited && Object.hasOwn(edited, key) ? edited[key] : (event?.edit?.data || event || {})[key] ?? defaultStarts;
  const id = `field-${key}`;
  const ph = fieldPlaceholders[key] ? ` placeholder="${escape(fieldPlaceholders[key])}"` : "";
  const content = kind === "datetime"
    ? customDateTimeInput({ id, name: key, value: formatLocal(value), ...(typeof options === "object" && options ? options : {}) })
    : kind === "textarea"
      ? `<textarea id="${id}" name="${key}" ${options}${ph}>${escape(value)}</textarea>`
      : `<input id="${id}" name="${key}" type="${kind}" value="${escape(value)}" ${options}${ph}>`;
  return `<div class="field"><div class="field-head"><label for="${id}">${labels[key]}</label>${helpButton(key)}</div>${content}</div>`;
}

function formPage() {
  if (!event && (loading || page()[1])) {
    main.innerHTML = heading(page()[1] ? "Заявка" : "Предложить встречу") + line();
    return;
  }
  const editing = event && ["open", "search", "reschedule"].includes(event.status);
  const copying = event?.status === "rejected";
  const isOwner = !!me?.roles?.owner;
  const editable = isOwner || !event || editing || copying || ["draft", "expired", "changes"].includes(event.status);
  const label = editing || (isOwner && event) ? "Изменения встречи" : copying ? "Копия заявки" : "Предложить встречу";
  if (!hasMember() || !editable) {
    main.innerHTML = heading(label) + line() + memberNotice() + (!editable ? notice("Эта заявка уже на проверке.") : "");
    return;
  }
  if (preview) {
    const item = {
      ...preview.data,
      kind: event?.kind || "meet",
      host: preview.showHost ? (me?.name || event?.host) : undefined,
      cohosts: event?.cohosts
    };
    main.innerHTML = `<section class="event-detail">${line()}${detailInfo(item)}
      <div class="actions">${button("submit-form", editing ? "Отправить правку" : "Отправить на проверку", true)}
      ${button("back-form", "Исправить")}</div></section>`;
    return;
  }
  const share = formRecovery?.showHost ?? event?.showHost ?? false;
  const chosenKind = formRecovery?.kind ?? event?.kind ?? "meet";
  main.innerHTML = heading(label) + line() + `<form id="event-form" class="card stack" novalidate>
    <p class="muted">${isOwner
      ? "Режим владельца: публикация и правки сразу, без правила 48 часов и проверки."
      : editing ? "Правки проверит админ. Для новой даты нужно минимум 48 часов и согласие хоста."
        : "Подайте заявку минимум за 48 часов. Как хост, вы отвечаете за проведение; если планы изменятся, предупредите за сутки."}</p>
    ${isOwner ? `<label class="field"><span>Тип события</span>${customSelect({
      name: "kind",
      value: chosenKind,
      options: [
        { value: "meet", label: "Встреча" },
        { value: "official", label: "Официальная сходка" }
      ]
    })}</label>` : ""}
    ${field("title", "text", "maxlength='100'")}
    <p class="compact muted">Время московское.</p>
    <div class="form-row dates">${field("starts", "datetime", { min: "2026-01-01T00:00", max: "2099-12-31T23:59", required: true })}${field("ends", "datetime", { min: "2026-01-01T00:00", max: "2099-12-31T23:59", anchorInput: "starts" })}</div>
    ${field("place", "text", "maxlength='180'")}
    ${field("description", "textarea", "maxlength='800'")}
    <div class="form-row">${field("age", "text", "maxlength='70'")}${field("cost", "text", "maxlength='100'")}</div>
    ${field("conditions", "text", "maxlength='250'")}${field("limit", "number", "min='5' step='1'")}
    ${editing && !isOwner ? "" : `<div class="check-row"><label class="check"><input type="checkbox" name="showHost" ${share ? "checked" : ""}><span>Показывать моё имя как хоста в публичной карточке</span></label>${helpButton("showHost")}</div>`}
    <div class="actions">
      ${isOwner ? button(event ? "owner-save" : "owner-publish", event ? "Сохранить сразу" : "Опубликовать сразу", true) : ""}
      <button type="submit" class="btn${isOwner ? "" : " primary"}">Предпросмотр</button>
      ${editing ? "" : button("draft", "Сохранить черновик")}${event?.status === "draft" ? button("discard", "Удалить черновик", "danger") : ""}
      <a class="btn" href="#mine">К моим встречам</a></div>
  </form>`;
}

function view() {
  const [section] = page();
  updateNav(section);
  if (section === "event" || section === "invite") eventPage();
  else if (section === "mine") minePage();
  else if (section === "settings") settingsPage();
  else if (section === "access") accessPage();
  else if (section === "awards") {
    if (loading) main.innerHTML = heading("ХСМ'26");
    else mountAwards(main, {
      back: lastTab === "manage" ? "#manage" : "#events",
      getSession: () => session,
      group: catalog?.group || group,
      mini: true,
      initialMode: page()[1] || "",
      authError: telegram?.initData && !session ? (message || "Переоткройте мини-апп в Telegram, чтобы проголосовать.") : "",
      onUnauthorized: () => { session = null; }
    });
  }
  else if (section === "inbox") main.innerHTML = heading("Уведомления") + (loading ? "" : line()) +
    (telegram?.initData ? inboxList(notifications, { mini: true }) : notice("Откройте мини-апп из Telegram, чтобы увидеть уведомления."));
  else if (section === "manage" && me?.roles?.mod) managePage();
  else if (section === "form") formPage();
  else eventsPage();
}

async function load(reset = false) {
  const run = ++generation;
  const [section, id] = page();
  if (reset) {
    event = null;
    people = null;
    message = "";
    preview = null;
    if (!forceFreshForm) formRecovery = null;
    forceFreshForm = false;
  }
  loading = true;
  view();
  try {
    if (!session && telegram?.initData) {
      try {
        const result = await api("mini", { data: { init: telegram.initData } });
        session = result.session;
      } catch (error) {
        if (run === generation) message = error.message;
      }
    }
    if (section === "awards") return;
    const results = await Promise.allSettled([
      api("calendar", { id: section === "event" && !session ? id : undefined }),
      session ? apiGet("me") : null,
      section === "access" && session ? apiGet("visit") : null,
      section === "inbox" && session ? apiGet("inbox") : null
    ]);
    if (run !== generation) return;
    if (results[0].status === "fulfilled") catalog = results[0].value;
    else if (section === "events" || !session) message = results[0].reason.message;
    if (results[1].status === "fulfilled") me = results[1].value;
    else if (session) message = results[1].reason.message;
    if (section === "access") {
      if (results[2].status === "fulfilled") access = results[2].value;
      else { access = null; message = results[2].reason.message; }
    }
    if (section === "inbox") {
      if (results[3].status === "fulfilled") notifications = results[3].value?.items;
      else { notifications = null; message = results[3].reason.message; }
    }
    if (section === "invite" && id) {
      const result = await apiGet("invitation", id);
      if (run !== generation) return;
      event = result;
    }
    if (["event", "form"].includes(section) && id) {
      const localItem = legacy.find(item => item.id === id);
      if (localItem) {
        event = localItem;
      } else {
        let detail;
        if (session && hasMember()) detail = await apiGet("event", id);
        else detail = (await api("calendar", { id })).events[0];
        if (run !== generation) return;
        event = detail;
      }
    }
    if (section === "manage" && me?.roles?.mod) {
      const data = await apiGet("manage");
      if (run !== generation) return;
      admin = data;
    }
  } catch (error) {
    if (run !== generation) return;
    message = error.message;
  } finally {
    if (run === generation) {
      loading = false;
      view();
      if (hostPrompt && !hostPromptShown && event?.id === hostPrompt[2] && event.roles?.host &&
          event.cycle === Number(hostPrompt[3]) &&
          ["open", "search"].includes(event.status)) {
        hostPromptShown = true;
        try {
          await handleAction(hostPrompt[1] === "yes" ? "hostYes" : "hostNo");
        } catch (error) { message = error.message; }
        if (run === generation) view();
      }
    }
  }
}

function readForm() {
  const form = document.querySelector("#event-form");
  if (!form) return null;
  const raw = Object.fromEntries(new FormData(form));
  const data = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
  return {
    showHost: data.showHost === "on",
    kind: data.kind === "official" ? "official" : "meet",
    data: { ...data, starts: parseLocal(data.starts), ends: parseLocal(data.ends),
      limit: data.limit ? Number(data.limit) : null }
  };
}

main.addEventListener("submit", post => {
  if (post.target.id !== "event-form") return;
  post.preventDefault();
  const draft = readForm();
  const customCheck = validateCustomControls(post.target, { focus: false });
  let invalidCustom = false;
  if (!["title", "starts", "place", "description"].every(key => draft.data[key])) {
    formRecovery = draft;
    message = "Укажите название, дату, место и описание.";
    invalidCustom = !draft.data.starts || !customCheck.valid;
  } else if (!customCheck.valid) {
    formRecovery = draft;
    message = customCheck.message;
    invalidCustom = true;
  } else if (draft.data.ends && draft.data.ends <= draft.data.starts) {
    formRecovery = draft;
    message = "Время окончания должно быть позже начала.";
  } else if (draft.data.limit !== null && (!Number.isInteger(draft.data.limit) || draft.data.limit < 5)) {
    formRecovery = draft;
    message = "Лимит мест должен быть целым числом от 5.";
  } else {
    message = "";
    preview = draft;
    formRecovery = draft;
  }
  view();
  if (invalidCustom) {
    validateCustomControls(main.querySelector("#event-form"));
  } else {
    window.scrollTo(0, 0);
  }
});

function doAction(action, extra = {}, item = event) {
  return apiPost("action", { action, id: item?.id, version: item?.version, ...extra });
}

async function saveForm(draft, submit) {
  const current = event?.status === "rejected" ? null : event;
  const isEdit = current && ["open", "search", "reschedule"].includes(current.status);
  if (isEdit) return doAction("edit", draft, current);
  if (submit && !current) return doAction("submit", draft, null);
  const saved = await doAction("draft", draft, current);
  event = saved;
  if (!submit) return saved;
  try {
    return await doAction("submit", {}, saved);
  } catch (error) {
    forceFreshForm = true;
    history.replaceState(null, "", `#form/${saved.id}`);
    throw error;
  }
}

async function handleAction(action) {
  if (action === "read-inbox") {
    const ids = notifications.filter(item => item.unread).map(item => item.id);
    notifications = (await apiPost("inbox", { ids })).items;
    if (me) me.notificationCount = notifications.filter(item => item.unread).length;
    return;
  }
  const [name, option, mode] = action.split(":");
  if (name === "copy-code" || name === "copy-invite") {
    const value = name === "copy-code" ? me.code : event.invitations?.find(invite => invite.id === option)?.url;
    if (!value) throw new Error("Ссылка пока недоступна.");
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      throw new Error("Не удалось скопировать автоматически, выделите текст вручную.");
    }
    message = name === "copy-code" ? "Код скопирован." : "Ссылка скопирована. Принять приглашение сможет только получатель.";
    return;
  }
  if (name === "people" && people) {
    people = null;
    return;
  }
  if (name === "people" || name === "people-next") {
    const next = name === "people-next" ? people?.next : 0;
    const result = await apiGet("people", event.id, { offset: next });
    people = { items: [...(next ? people.items : []), ...result.people], next: result.next };
    return;
  }
  if (name === "open-site") {
    const targetUrl = new URL("./", location.href).href;
    if (telegram?.openLink) telegram.openLink(targetUrl);
    else window.open(targetUrl, "_blank", "noopener,noreferrer");
    return;
  }
  if (name === "back-form") {
    preview = null;
    window.scrollTo(0, 0);
    return;
  }
  if (name === "discard") {
    if (!await dialog("Удалить черновик?", "", "Удалить")) return;
    await doAction("discard");
    go("mine");
    return;
  }
  if (name === "owner-publish" || name === "owner-save") {
    const formEl = document.querySelector("#event-form");
    const customCheck = preview ? { valid: true, message: "" } : validateCustomControls(formEl, { focus: false });
    const draft = preview || readForm();
    formRecovery = draft;
    if (!["title", "starts", "place", "description"].every(k => draft.data[k])) {
      throw new Error("Укажите название, дату, место и описание.");
    }
    if (!customCheck.valid) {
      throw new Error(customCheck.message);
    }
    if (draft.data.ends && draft.data.ends <= draft.data.starts) {
      throw new Error("Время окончания должно быть позже начала.");
    }
    const saved = await doAction(name === "owner-publish" ? "ownerPublish" : "ownerEdit", draft, name === "owner-save" ? event : null);
    event = saved;
    preview = null;
    formRecovery = null;
    message = name === "owner-publish" ? "Опубликовано сразу." : "Изменения сохранены сразу.";
    go(`event/${saved.id}`);
    return;
  }
  if (name === "owner-kind") {
    event = await doAction("ownerKind");
    message = event.kind === "official" ? "Теперь это официальная сходка." : "Теперь это обычная встреча.";
    return;
  }
  if (name === "owner-delete") {
    if (!await dialog("Удалить встречу навсегда?", "<p>Событие, записи и очередь будут удалены без возможности восстановления.</p>", "Удалить")) return;
    await doAction("ownerDelete", { confirm: true });
    message = "Встреча удалена.";
    go("events");
    return;
  }
  if (name === "draft" || name === "submit-form") {
    const draft = name === "draft" ? readForm() : preview;
    const saved = await saveForm(draft, name === "submit-form");
    preview = null;
    formRecovery = null;
    go(saved.status === "draft" ? "mine" : `event/${saved.id}`);
    return;
  }
  if (name.startsWith("rsvp-")) {
    const target = name.slice(5);
    if (target === "queue" && !await dialog("Встать в очередь?",
      "<p>Если освободится место, бот автоматически запишет вас и пришлёт сообщение. Выйти из очереди можно в любой момент до встречи.</p>", "Встать в очередь")) return;
    if (event.registration === "queue" && target === "maybe" &&
        !await dialog('Перейти в "Возможно"?', "<p>Вы потеряете своё место в очереди.</p>", "Продолжить")) return;
    event = await doAction("rsvp", { target, consent: target === "queue" });
    people = null;
    message = target === "none" ? "Запись снята." : "";
    return;
  }
  if (name === "invite") {
    const kind = { helper: "соорганизатора", host: "нового хоста", official: "ответственного за сходку" }[option];
    const profile = await dialog(`Выбрать ${kind}`,
      `<p>Попросите участника открыть бота и передать код из настроек.</p>
      ${event.helpers?.length ? `<label class="field"><span>Принятые соорганизаторы</span>${customSelect({
        name: "helper",
        value: "",
        placeholder: "Выбрать",
        options: [
          { value: "", label: "Выбрать" },
          ...event.helpers.map(helper => ({ value: helper.id, label: helper.name || helper.id }))
        ]
      })}</label>` : ""}
      <label class="field"><span>Код из настроек</span><input name="code" inputmode="numeric" maxlength="16"></label>`, "Найти");
    if (!profile) return;
    const user = await apiGet("lookup", event.id, { code: profile.code.trim() || profile.helper || "" });
    if (!await dialog("Отправить приглашение?",
      `<p>${escape(user.name)}${user.username ? ` · @${escape(user.username)}` : ""}</p>
      <p>Роль появится только после согласия.</p>`, "Пригласить")) return;
    await doAction("invite", { kind: option, to: user.id });
    message = "Приглашение создано. Если ЛС закрыты, отправьте участнику ссылку из карточки.";
    event = await apiGet("event", event.id);
    return;
  }
  if (["accept", "decline", "revoke"].includes(name)) {
    event = await doAction("inviteAnswer", { invite: option, answer: name });
    if (page()[0] === "invite") go(`event/${event.id}`);
    return;
  }
  if (name === "helper-privacy") {
    event = await doAction("helperPrivacy", { show: !event.showHelper });
    return;
  }
  if (name === "remove-helper") {
    if (await dialog("Снять роль соорганизатора?", "<p>Личная запись на встречу сохранится.</p>", "Снять роль")) {
      event = await doAction("helperRemove", { to: option });
    }
    return;
  }
  if (name === "moderate") {
    const final = await dialog({ approve: "Одобрить заявку?", changes: "Запросить уточнение", reject: "Отклонить заявку?" }[option],
      option === "approve" ? `<p>${mode === "edit" ? "Публичная карточка обновится." : "Встреча появится на сайте и в очереди публикации Telegram."}</p>`
        : "<label class='field'><span>Сообщение автору</span><textarea name='reason' maxlength='500'></textarea></label>", "Подтвердить");
    if (final) event = await doAction("moderate", { decision: option, edit: mode === "edit", reason: final.reason });
    return;
  }
  if (name === "news") {
    const post = await doAction("previewPost");
    if (await dialog("Публикация в новостях", `<p>Канал ${escape(event.newsDestination.chat)}${event.newsDestination.thread ?
      ` · тема ${escape(event.newsDestination.thread)}` : ""}</p><p class="details">${escape(post.text)}</p>`, "Опубликовать")) {
      event = await doAction("news", { confirm: true });
    }
    return;
  }
  if (name === "repair") {
    const input = await dialog("Сверить публикацию",
      "<p>Проверьте нужную тему или канал. Если анонс уже вышел, укажите номер сообщения из ссылки. Если его нет или сбой при редактировании, оставьте поле пустым.</p><label class='field'><span>Номер сообщения</span><input type='number' name='message' min='1'></label>", "Подтвердить");
    if (input) event = await doAction("repair", { channel: option, message: input.message ? Number(input.message) : null, confirm: true });
    return;
  }
  const prompts = {
    hostNo: ["Сообщить, что не сможете провести?", "Запись поставится на паузу. Если за сутки до старта не найдётся новый хост, встречу перенесём (если до старта меньше суток, перенос сразу)."],
    hostYes: ["Подтвердить готовность хоста?", "Дата встречи сохранится."],
    cancel: ["Отменить встречу?", "Запись закроется. Бот уведомит тех, кто записан, рассматривает встречу или ждёт в очереди."],
    official: ["Сделать встречу официальной сходкой?", "Вы берёте ответственность за проведение. Ссылка и записи сохранятся. Новость публикуется отдельно."],
    dateConsent: ["Подтвердить новую дату?", "Администрация проверит предложенный перенос."],
    dismiss: ["Закрыть предложение?", "Встреча останется обычной."]
  };
  if (!prompts[name]) return;
  const [label, copy] = prompts[name];
  const details = name === "hostYes" && !event.roles.host
    ? "<label class='field'><span>Как получено подтверждение</span><input name='reason' maxlength='500' required></label>" : "";
  const result = await dialog(label, `<p>${escape(copy)}</p>${details}`, "Подтвердить");
  if (result) event = await doAction(name, { confirm: true, reason: result.reason });
}

main.addEventListener("click", async click => {
  const control = click.target.closest("[data-action]");
  if (!control || inFlight || control.dataset.action === "bug-report") return;
  inFlight = true;
  control.disabled = true;
  const initial = location.hash;
  try {
    message = "";
    await handleAction(control.dataset.action);
  } catch (error) {
    if (error.status === 401) session = null;
    if (control.dataset.action === "submit-form") preview = null;
    message = error.message;
    if (error.code === "version" && control.dataset.action === "owner-save") {
      preview = null;
    } else if (["version", "refresh", "full"].includes(error.code) && event?.id) {
      formRecovery ||= readForm() || preview;
      preview = null;
      try { event = await apiGet("event", event.id); } catch { /* Keep the current view available. */ }
    }
    window.scrollTo(0, 0);
  } finally {
    inFlight = false;
    if (initial === location.hash || forceFreshForm) {
      forceFreshForm = false;
      view();
      if (["people", "people-next"].includes(control.dataset.action)) {
        (main.querySelector(`[data-action="${control.dataset.action}"]`) ||
          main.querySelector('[data-action="people"]'))?.focus({ preventScroll: true });
      } else if (message && ["owner-publish", "owner-save"].includes(control.dataset.action)) {
        validateCustomControls(main.querySelector("#event-form"));
      }
    }
  }
});

main.addEventListener("change", async change => {
  if (change.target.id !== "reminders" || inFlight) return;
  inFlight = true;
  const next = change.target.checked;
  try {
    await apiPost("settings", { reminders: next });
    me.reminders = next;
    message = "Настройки сохранены.";
  } catch (error) { message = error.message; }
  finally {
    inFlight = false;
    view();
  }
});

let activeHelp = null;
function closeHelp() {
  if (!activeHelp) return;
  activeHelp.btn.setAttribute("aria-expanded", "false");
  activeHelp.btn.removeAttribute("aria-describedby");
  activeHelp.pop.remove();
  activeHelp = null;
}

function toggleHelp(btn) {
  const key = btn.dataset.help;
  const text = fieldHelp[key];
  if (!text) return;
  if (activeHelp?.btn === btn) {
    closeHelp();
    return;
  }
  closeHelp();
  const pop = document.createElement("div");
  pop.className = "help-popover";
  pop.id = `help-pop-${key}`;
  pop.setAttribute("role", "tooltip");
  pop.textContent = text;
  document.body.append(pop);
  const rect = btn.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  const margin = 8;
  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const pos = spaceBelow >= popRect.height + 8 || spaceBelow >= rect.top ? "bottom" : "top";
  pop.dataset.pos = pos;
  const rawTop = pos === "bottom" ? rect.bottom + 8 : rect.top - popRect.height - 8;
  const top = Math.max(margin, Math.min(rawTop, window.innerHeight - popRect.height - margin));
  const center = rect.left + rect.width / 2;
  const left = Math.max(margin, Math.min(center - popRect.width / 2, window.innerWidth - popRect.width - margin));
  pop.style.top = `${Math.round(top)}px`;
  pop.style.left = `${Math.round(left)}px`;
  btn.setAttribute("aria-expanded", "true");
  btn.setAttribute("aria-describedby", pop.id);
  activeHelp = { btn, pop };
}

let lastWidth = window.innerWidth;
document.addEventListener("pointerdown", event => {
  if (event.target.closest("[data-help]")) event.preventDefault();
});
document.addEventListener("click", event => {
  const btn = event.target.closest("[data-help]");
  if (btn) {
    event.preventDefault();
    event.stopPropagation();
    toggleHelp(btn);
    return;
  }
  if (activeHelp && !event.target.closest(".help-popover")) closeHelp();
});
document.addEventListener("keydown", event => { if (event.key === "Escape") closeHelp(); });
window.addEventListener("scroll", closeHelp, true);
window.addEventListener("resize", () => {
  if (window.innerWidth !== lastWidth) {
    lastWidth = window.innerWidth;
    closeHelp();
  }
});

telegram?.ready();
telegram?.expand();
try {
  telegram?.setHeaderColor?.("#ffffff");
  telegram?.setBackgroundColor?.("#ffffff");
  telegram?.setBottomBarColor?.("#fcf8f9");
} catch { /* Unsupported in older Telegram clients */ }
telegram?.BackButton?.onClick(() => {
  const [sec, id] = page();
  if (sec === "form") go(id ? `event/${id}` : lastTab);
  else go(lastTab);
});
bindBugReport({ getSession: () => session, source: "mini" });
bindAccessForm(main, () => session, result => { access = result; view(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  const [section] = page();
  if (section === "inbox" || (section === "access" && !main.querySelector("[data-access-form]"))) void load();
});
window.addEventListener("hashchange", () => {
  closeHelp();
  for (const modal of document.querySelectorAll("dialog[open]")) modal.close();
  window.scrollTo(0, 0);
  void load(true);
});
void load(true);
