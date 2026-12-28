import { api, customSelect, dialog, escape } from "./hub-ui.js";

const SVG_REFRESH = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';
const SVG_UP = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';
const SVG_DOWN = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
const SVG_NOTE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const SVG_CLOSE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
const SVG_PLUS = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
const SVG_DOWNLOAD = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';

const plural = new Intl.PluralRules("ru-RU");
const percent = new Intl.NumberFormat("ru-RU", { style: "percent", maximumFractionDigits: 1 });
const timeFmt = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Moscow" });
const voiceWord = n => ({ one: "голос", few: "голоса", many: "голосов", other: "голоса" })[plural.select(n)];
const personWord = n => ({ one: "участник", few: "участника", many: "участников", other: "участника" })[plural.select(n)];
const awardWord = n => ({ one: "номинация", few: "номинации", many: "номинаций", other: "номинации" })[plural.select(n)];
const groupWord = n => ({ one: "раздел", few: "раздела", many: "разделов", other: "раздела" })[plural.select(n)];
const candWord = n => ({ one: "вариант", few: "варианта", many: "вариантов", other: "варианта" })[plural.select(n)];

let idSeq = 0;
const uid = () => `ae-${++idSeq}`;

export function mountAwardsLive(root, { getSession, onUnauthorized }) {
  root.innerHTML = `<div class="awards-live">
    <div class="awards-live-head">
      <div class="awards-live-meta">
        <span class="live-pill"><i class="live-dot" aria-hidden="true"></i>Live</span>
        <span class="awards-live-voters" aria-live="polite">Загружаем…</span>
      </div>
      <div class="awards-live-actions">
        <span class="awards-live-updated" aria-live="polite"></span>
        <button type="button" class="btn secondary awards-live-refresh" data-live-refresh aria-label="Обновить">${SVG_REFRESH}<span>Обновить</span></button>
      </div>
    </div>
    <div class="awards-live-tabs" role="tablist" aria-label="Режим отображения">
      <button type="button" role="tab" aria-selected="true" data-live-tab="detail">По номинации</button>
      <button type="button" role="tab" aria-selected="false" data-live-tab="summary">Сводка</button>
    </div>
    <p class="notice awards-live-error" role="alert" hidden></p>
    <div class="awards-live-body"></div>
  </div>`;

  const container = root.querySelector(".awards-live");
  const votersEl = root.querySelector(".awards-live-voters");
  const updatedEl = root.querySelector(".awards-live-updated");
  const refreshBtn = root.querySelector("[data-live-refresh]");
  const errorEl = root.querySelector(".awards-live-error");
  const bodyEl = root.querySelector(".awards-live-body");

  let tab = "detail";
  let selectedTitle = "";
  let latest = null;
  let polling = false;
  let timer = null;
  let expandedNames = new Set();

  function stop() {
    clearInterval(timer);
    timer = null;
    document.removeEventListener("visibilitychange", onVisibility);
  }

  function renderTabs() {
    for (const btn of root.querySelectorAll("[data-live-tab]")) {
      btn.setAttribute("aria-selected", String(btn.dataset.liveTab === tab));
    }
  }

  function renderSummary(data) {
    bodyEl.innerHTML = `<div class="awards-live-summary">${data.groups.map(group => `<section class="rules-block">
      <h2>${escape(group.group)}</h2>
      <div class="detail-rows">${group.awards.map(item => {
        const best = item.rankings[0]?.count || 0;
        const leaders = best ? item.rankings.filter(row => row.count === best) : [];
        const leaderText = !best
          ? "Пока нет голосов"
          : leaders.length > 1
            ? `Ничья: ${leaders.map(row => row.name).join(", ")}`
            : leaders[0].name;
        const shareText = best ? `${best} · ${percent.format(leaders[0].share)}` : "0";
        return `<button type="button" class="action-row live-summary-row" data-jump-award="${escape(item.title)}">
          <span class="live-summary-main"><strong>${escape(item.title)}</strong><span class="live-summary-leader">${escape(leaderText)}</span></span>
          <span class="live-summary-stat"><strong>${escape(shareText)}</strong><span>${item.total} ${voiceWord(item.total)}</span></span>
          <span class="chevron" aria-hidden="true"></span>
        </button>`;
      }).join("")}</div>
    </section>`).join("")}</div>`;
  }

  function renderDetail(data, { smooth = false } = {}) {
    const allAwards = data.groups.flatMap(group => group.awards);
    if (!allAwards.length) {
      bodyEl.innerHTML = '<p class="muted">Номинаций пока нет.</p>';
      return;
    }
    if (!allAwards.some(item => item.title === selectedTitle)) {
      selectedTitle = allAwards[0].title;
    }
    const current = allAwards.find(item => item.title === selectedTitle) || allAwards[0];
    const best = current.rankings[0]?.count || 0;
    const orderKey = current.rankings.map(row => row.name).join("\n");

    const existingList = smooth && bodyEl.querySelector(".awards-live-detail[data-award]")?.dataset.award === current.title
      ? bodyEl.querySelector(".awards-live-list")
      : null;

    if (existingList && existingList.dataset.order === orderKey) {
      const totalLabel = bodyEl.querySelector(".awards-total");
      if (totalLabel) totalLabel.textContent = current.total ? `${current.total} ${voiceWord(current.total)}` : "Голосов пока нет";
      const rows = existingList.querySelectorAll(".award-result");
      current.rankings.forEach((row, idx) => {
        const li = rows[idx];
        if (!li) return;
        li.classList.toggle("award-winner", Boolean(best && row.count === best));
        li.style.setProperty("--award-share", `${Math.max(0, Math.min(1, Number(row.share) || 0)) * 100}%`);
        const metric = li.querySelector(".award-result-metric");
        if (metric) {
          metric.innerHTML = `${row.count ? `<span class="award-live-count">${row.count}</span>` : ""}<strong>${percent.format(row.share)}</strong>`;
        }
      });
      return;
    }

    const options = data.groups.flatMap(group => group.awards.map(item => ({
      value: item.title,
      label: item.title,
      group: group.group
    })));
    bodyEl.innerHTML = `<div class="awards-live-detail" data-award="${escape(current.title)}">
      <div class="awards-results-head">
        <div class="awards-nomination">
          <span class="visually-hidden" id="awards-live-nomination-label">Номинация</span>
          ${customSelect({ id: "awards-live-nomination", name: "live-nomination", value: current.title, options, labelledBy: "awards-live-nomination-label" })}
        </div>
        <p class="awards-total" aria-live="polite">${current.total ? `${current.total} ${voiceWord(current.total)}` : "Голосов пока нет"}</p>
      </div>
      <div class="awards-rankings awards-live-rankings">
        <ol class="awards-live-list" data-order="${escape(orderKey)}">${current.rankings.map(({ name, count, share, description }, position) => {
          const isOpen = expandedNames.has(`${current.title}::${name}`);
          return `<li class="award-result${best && count === best ? " award-winner" : ""}${smooth ? " is-live-steady" : ""}"
            style="--award-delay:${Math.min(position, 9) * 45}ms; --award-share:${Math.max(0, Math.min(1, Number(share) || 0)) * 100}%">
            <div class="award-result-label">
              ${description
                ? `<button type="button" class="award-result-toggle" data-live-name="${escape(name)}" aria-expanded="${isOpen}" aria-controls="live-desc-${position}">${escape(name)} <span class="chevron" aria-hidden="true"></span></button>`
                : `<span>${escape(name)}</span>`}
              <span class="award-result-metric">${count ? `<span class="award-live-count">${count}</span>` : ""}<strong>${percent.format(share)}</strong></span>
            </div>
            <div class="award-track" aria-hidden="true"><i></i></div>
            ${description ? `<div id="live-desc-${position}" class="award-result-description" aria-hidden="${!isOpen}"><div><p>${escape(description)}</p></div></div>` : ""}
          </li>`;
        }).join("")}</ol>
      </div>
    </div>`;

    const input = bodyEl.querySelector('input[name="live-nomination"]');
    input?.addEventListener("change", () => {
      selectedTitle = input.value;
      renderDetail(latest, { smooth: false });
    });
  }

  function renderData(data, { smooth = false } = {}) {
    latest = data;
    votersEl.textContent = `${data.voters} ${personWord(data.voters)} · ${data.totalBallots} ${voiceWord(data.totalBallots)}`;
    updatedEl.textContent = `Обновлено в ${timeFmt.format((data.updatedAt || Math.floor(Date.now() / 1000)) * 1000)}`;
    errorEl.hidden = true;
    renderTabs();
    if (tab === "summary") renderSummary(data);
    else renderDetail(data, { smooth });
  }

  async function pull({ silent = false } = {}) {
    if (!container.isConnected) {
      stop();
      return;
    }
    if (polling) return;
    polling = true;
    if (!silent) refreshBtn.classList.add("is-spinning");
    try {
      const data = await api("awards", { session: getSession(), query: { view: "live" }, silent: true });
      if (!container.isConnected) {
        stop();
        return;
      }
      renderData(data, { smooth: silent && Boolean(latest) });
    } catch (error) {
      if (!container.isConnected) {
        stop();
        return;
      }
      if (error.status === 401) {
        stop();
        onUnauthorized?.();
        return;
      }
      if (!latest || !silent) {
        errorEl.textContent = error.message;
        errorEl.hidden = false;
      } else {
        updatedEl.textContent = "Нет связи, пробуем снова…";
      }
    } finally {
      polling = false;
      refreshBtn.classList.remove("is-spinning");
    }
  }

  const onVisibility = () => {
    if (!container.isConnected) {
      stop();
      return;
    }
    if (!document.hidden) void pull({ silent: true });
  };

  container.addEventListener("click", event => {
    const tabBtn = event.target.closest("[data-live-tab]");
    if (tabBtn && tabBtn.dataset.liveTab !== tab) {
      tab = tabBtn.dataset.liveTab;
      if (latest) renderData(latest, { smooth: false });
      return;
    }
    if (event.target.closest("[data-live-refresh]")) {
      void pull({ silent: false });
      return;
    }
    const jump = event.target.closest("[data-jump-award]");
    if (jump && latest) {
      selectedTitle = jump.dataset.jumpAward;
      tab = "detail";
      renderData(latest, { smooth: false });
      window.scrollTo(0, 0);
      return;
    }
    const toggle = event.target.closest(".award-result-toggle");
    if (toggle) {
      const expanded = toggle.getAttribute("aria-expanded") !== "true";
      const key = `${selectedTitle}::${toggle.dataset.liveName}`;
      if (expanded) expandedNames.add(key);
      else expandedNames.delete(key);
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.closest(".award-result").querySelector(".award-result-description").setAttribute("aria-hidden", String(!expanded));
    }
  });

  document.addEventListener("visibilitychange", onVisibility);
  timer = setInterval(() => {
    if (!document.hidden) void pull({ silent: true });
  }, 5000);
  void pull({ silent: false });
  return stop;
}

function cloneGroups(groups) {
  return (groups || []).map(groupEntry => ({
    id: uid(),
    group: groupEntry.group,
    awards: (groupEntry.awards || []).map(item => ({
      id: uid(),
      origTitle: item.title,
      title: item.title,
      candidates: (item.candidates || []).map(name => ({
        id: uid(),
        origName: name,
        name,
        description: Object.hasOwn(item.descriptions || {}, name) ? item.descriptions[name] : ""
      }))
    }))
  }));
}

export function mountAwardsEditor(root, initialData, { getSession, onSaved, onUnauthorized, onDirtyChange }) {
  root.innerHTML = '<div class="awards-editor-host"></div>';
  const host = root.querySelector(".awards-editor-host");
  let baseData = initialData;
  let ballotVersion = Number(initialData.ballotVersion) || 0;
  let draft = cloneGroups(initialData.groups);
  let dirty = false;
  let saving = false;
  let statusText = "";
  let statusIsError = false;
  const openAwards = new Set();
  const openDescriptions = new Set();

  function setDirty(next) {
    dirty = next;
    onDirtyChange?.(next);
  }

  function findGroup(groupId) {
    return draft.find(item => item.id === groupId);
  }

  function findAward(awardId) {
    for (const groupEntry of draft) {
      const awardItem = groupEntry.awards.find(item => item.id === awardId);
      if (awardItem) return { groupEntry, awardItem };
    }
    return null;
  }

  function statsText() {
    const awardsCount = draft.reduce((sum, g) => sum + g.awards.length, 0);
    const candCount = draft.reduce((sum, g) => sum + g.awards.reduce((s, a) => s + a.candidates.length, 0), 0);
    return `${draft.length} ${groupWord(draft.length)} · ${awardsCount} ${awardWord(awardsCount)} · ${candCount} ${candWord(candCount)}`;
  }

  function updateChrome() {
    const stats = host.querySelector(".ae-stats");
    if (stats) stats.textContent = statsText();
    const status = host.querySelector(".ae-status");
    if (status) {
      status.textContent = statusText || (dirty ? "Есть несохранённые правки." : "");
      status.classList.toggle("is-error", statusIsError);
    }
    const resetBtn = host.querySelector("[data-ae-reset]");
    if (resetBtn) resetBtn.hidden = !dirty;
    const saveBtn = host.querySelector("[data-ae-save]");
    if (saveBtn) saveBtn.disabled = saving;
  }

  function buildPayload() {
    const seenGroups = new Set();
    const seenAwards = new Set();
    const awardRenames = [];
    const candidateRenames = [];
    const groups = [];
    let totalCandidates = 0;

    if (!draft.length) throw new Error("Добавьте хотя бы один раздел.");
    for (const groupEntry of draft) {
      const groupName = groupEntry.group.trim();
      if (!groupName) throw new Error("Укажите название каждого раздела.");
      if (seenGroups.has(groupName)) throw new Error(`Раздел "${groupName}" указан дважды.`);
      seenGroups.add(groupName);
      const awards = [];
      for (const awardItem of groupEntry.awards) {
        const title = awardItem.title.trim();
        if (!title) throw new Error(`Укажите название номинации в разделе "${groupName}".`);
        if (seenAwards.has(title)) throw new Error(`Номинация "${title}" повторяется.`);
        seenAwards.add(title);
        if (awardItem.origTitle && awardItem.origTitle !== title) {
          awardRenames.push({ from: awardItem.origTitle, to: title });
        }
        const seenCandidates = new Set();
        const candidates = [];
        const descriptions = {};
        for (const cand of awardItem.candidates) {
          const name = cand.name.trim();
          if (!name) throw new Error(`Пустое имя кандидата в номинации "${title}".`);
          if (seenCandidates.has(name)) throw new Error(`Кандидат "${name}" повторяется в "${title}".`);
          seenCandidates.add(name);
          candidates.push(name);
          totalCandidates += 1;
          if (awardItem.origTitle && cand.origName && cand.origName !== name) {
            candidateRenames.push({ award: title, from: cand.origName, to: name });
          }
          const desc = cand.description.trim();
          if (desc) descriptions[name] = desc;
        }
        awards.push(Object.keys(descriptions).length ? { title, candidates, descriptions } : { title, candidates });
      }
      groups.push({ group: groupName, awards });
    }
    if (!totalCandidates) throw new Error("Добавьте хотя бы одного кандидата.");
    return {
      action: "saveBallot",
      version: ballotVersion,
      groups,
      renames: { awards: awardRenames, candidates: candidateRenames }
    };
  }

  function render() {
    const groupOptions = draft.map(item => ({ value: item.id, label: item.group.trim() || "Без названия" }));
    host.innerHTML = `<div class="awards-editor">
      <div class="ae-intro">
        <p class="muted">Добавляйте и правьте номинации, кандидатов и описания прямо здесь. При переименовании уже отданные голоса сохраняются.</p>
        <div class="ae-toolbar">
          <span class="ae-stats">${escape(statsText())}</span>
          <div class="actions">
            <button type="button" class="btn secondary ae-compact-btn" data-ae-add-group>${SVG_PLUS}<span>Раздел</span></button>
            <button type="button" class="btn secondary ae-compact-btn" data-ae-export>${SVG_DOWNLOAD}<span>JSON</span></button>
          </div>
        </div>
      </div>
      <div class="ae-groups">${draft.map(groupEntry => `<section class="rules-block ae-group" data-group-id="${groupEntry.id}">
        <div class="ae-group-head">
          <input type="text" class="ae-group-input" maxlength="80" value="${escape(groupEntry.group)}" aria-label="Название раздела" placeholder="Название раздела" data-group-name="${groupEntry.id}">
          <div class="ae-group-actions">
            <button type="button" class="btn secondary ae-compact-btn" data-ae-add-award="${groupEntry.id}">${SVG_PLUS}<span>Номинация</span></button>
            ${draft.length > 1 ? `<button type="button" class="btn text danger ae-icon-btn" data-ae-del-group="${groupEntry.id}" aria-label="Удалить раздел" title="Удалить раздел">${SVG_CLOSE}</button>` : ""}
          </div>
        </div>
        <div class="ae-awards">${groupEntry.awards.length ? groupEntry.awards.map((awardItem, awardIdx) => {
          const isOpen = openAwards.has(awardItem.id);
          return `<details class="ae-award" data-award-id="${awardItem.id}"${isOpen ? " open" : ""}>
            <summary class="ae-award-summary">
              <span class="ae-award-title">${escape(awardItem.title.trim() || "Новая номинация")}</span>
              <span class="ae-award-count">${awardItem.candidates.length}</span>
              <span class="chevron" aria-hidden="true"></span>
            </summary>
            <div class="ae-award-body">
              <div class="ae-award-meta">
                <label class="field"><span>Название номинации</span>
                  <input type="text" maxlength="100" value="${escape(awardItem.title)}" placeholder="Например: Скандал года" data-award-title="${awardItem.id}">
                </label>
                <div class="ae-award-controls">
                  ${draft.length > 1 ? `<div class="ae-move-group"><span class="visually-hidden" id="ae-grp-lbl-${awardItem.id}">Раздел</span>${customSelect({
                    id: `ae-grp-${awardItem.id}`,
                    name: `group-${awardItem.id}`,
                    value: groupEntry.id,
                    options: groupOptions,
                    labelledBy: `ae-grp-lbl-${awardItem.id}`
                  })}</div>` : ""}
                  <div class="ae-order-btns">
                    <button type="button" class="btn secondary ae-icon-btn" data-ae-move-award="${awardItem.id}:-1" aria-label="Поднять выше"${awardIdx === 0 ? " disabled" : ""}>${SVG_UP}</button>
                    <button type="button" class="btn secondary ae-icon-btn" data-ae-move-award="${awardItem.id}:1" aria-label="Опустить ниже"${awardIdx === groupEntry.awards.length - 1 ? " disabled" : ""}>${SVG_DOWN}</button>
                    <button type="button" class="btn text danger ae-compact-btn" data-ae-del-award="${awardItem.id}">Удалить</button>
                  </div>
                </div>
              </div>
              <div class="ae-candidates">
                ${awardItem.candidates.length ? awardItem.candidates.map(cand => {
                  const hasDesc = Boolean(cand.description.trim());
                  const descOpen = openDescriptions.has(cand.id);
                  return `<div class="ae-cand" data-cand-id="${cand.id}">
                    <div class="ae-cand-row">
                      <input type="text" maxlength="240" value="${escape(cand.name)}" aria-label="Имя кандидата" placeholder="Кандидат" data-cand-name="${awardItem.id}:${cand.id}">
                      <button type="button" class="btn secondary ae-icon-btn${hasDesc ? " has-desc" : ""}" data-ae-toggle-desc="${cand.id}" aria-expanded="${descOpen}" aria-label="${hasDesc ? "Редактировать описание" : "Добавить описание"}" title="${hasDesc ? "Редактировать описание" : "Добавить описание"}">${SVG_NOTE}</button>
                      <button type="button" class="btn secondary ae-icon-btn danger" data-ae-del-cand="${awardItem.id}:${cand.id}" aria-label="Удалить кандидата" title="Удалить кандидата">${SVG_CLOSE}</button>
                    </div>
                    ${!descOpen && hasDesc ? `<button type="button" class="ae-desc-preview" data-ae-toggle-desc="${cand.id}">${escape(cand.description.trim())}</button>` : ""}
                    ${descOpen ? `<textarea class="ae-desc-input" rows="2" maxlength="1500" placeholder="Описание кандидата (показывается при выборе и по клику в итогах)" data-cand-desc="${awardItem.id}:${cand.id}">${escape(cand.description)}</textarea>` : ""}
                  </div>`;
                }).join("") : '<p class="muted compact">Кандидатов пока нет. Добавьте первого ниже.</p>'}
              </div>
              <div class="ae-add-cand" data-add-box="${awardItem.id}">
                <input type="text" maxlength="240" placeholder="Новый кандидат" aria-label="Новый кандидат" data-new-cand-name="${awardItem.id}">
                <input type="text" maxlength="1500" placeholder="Описание (необязательно)" aria-label="Описание нового кандидата" data-new-cand-desc="${awardItem.id}">
                <button type="button" class="btn secondary ae-compact-btn" data-ae-add-cand="${awardItem.id}">${SVG_PLUS}<span>Добавить</span></button>
              </div>
              <p class="ae-inline-error" data-add-error="${awardItem.id}" role="alert" hidden></p>
            </div>
          </details>`;
        }).join("") : '<p class="muted compact">В этом разделе пока нет номинаций.</p>'}</div>
      </section>`).join("")}</div>
      <div class="award-save ae-save-bar">
        <button type="button" class="btn primary" data-ae-save${saving ? " disabled" : ""}>Сохранить бюллетень</button>
        <button type="button" class="btn secondary" data-ae-reset${dirty ? "" : " hidden"}>Сбросить</button>
        <p class="ae-status${statusIsError ? " is-error" : ""}" role="status">${escape(statusText || (dirty ? "Есть несохранённые правки." : ""))}</p>
      </div>
    </div>`;

    for (const details of host.querySelectorAll(".ae-award")) {
      details.addEventListener("toggle", () => {
        if (details.open) openAwards.add(details.dataset.awardId);
        else openAwards.delete(details.dataset.awardId);
      });
    }
  }

  function addCandidate(awardId) {
    const found = findAward(awardId);
    if (!found) return;
    const nameInput = host.querySelector(`[data-new-cand-name="${awardId}"]`);
    const descInput = host.querySelector(`[data-new-cand-desc="${awardId}"]`);
    const errEl = host.querySelector(`[data-add-error="${awardId}"]`);
    const name = (nameInput?.value || "").trim();
    const description = (descInput?.value || "").trim();
    if (!name) {
      if (errEl) {
        errEl.textContent = "Введите имя кандидата.";
        errEl.hidden = false;
      }
      nameInput?.focus();
      return;
    }
    if (found.awardItem.candidates.some(c => c.name.trim().toLowerCase() === name.toLowerCase())) {
      if (errEl) {
        errEl.textContent = "Такой кандидат уже есть в этой номинации.";
        errEl.hidden = false;
      }
      nameInput?.focus();
      return;
    }
    found.awardItem.candidates.push({ id: uid(), origName: null, name, description });
    statusText = "";
    statusIsError = false;
    setDirty(true);
    render();
    host.querySelector(`[data-new-cand-name="${awardId}"]`)?.focus();
  }

  host.addEventListener("input", event => {
    const target = event.target;
    if (target.dataset.groupName) {
      const groupEntry = findGroup(target.dataset.groupName);
      if (!groupEntry) return;
      groupEntry.group = target.value;
      statusText = "";
      statusIsError = false;
      setDirty(true);
      updateChrome();
      return;
    }
    if (target.dataset.awardTitle) {
      const found = findAward(target.dataset.awardTitle);
      if (!found) return;
      found.awardItem.title = target.value;
      const summaryTitle = target.closest(".ae-award")?.querySelector(".ae-award-title");
      if (summaryTitle) summaryTitle.textContent = target.value.trim() || "Новая номинация";
      statusText = "";
      statusIsError = false;
      setDirty(true);
      updateChrome();
      return;
    }
    if (target.dataset.candName) {
      const [awardId, candId] = target.dataset.candName.split(":");
      const cand = findAward(awardId)?.awardItem.candidates.find(c => c.id === candId);
      if (!cand) return;
      cand.name = target.value;
      statusText = "";
      statusIsError = false;
      setDirty(true);
      updateChrome();
      return;
    }
    if (target.dataset.candDesc) {
      const [awardId, candId] = target.dataset.candDesc.split(":");
      const cand = findAward(awardId)?.awardItem.candidates.find(c => c.id === candId);
      if (!cand) return;
      cand.description = target.value;
      const btn = target.closest(".ae-cand")?.querySelector("[data-ae-toggle-desc]");
      if (btn) btn.classList.toggle("has-desc", Boolean(target.value.trim()));
      statusText = "";
      statusIsError = false;
      setDirty(true);
      updateChrome();
    }
  });

  host.addEventListener("change", event => {
    const target = event.target;
    if (target.type === "hidden" && target.name?.startsWith("group-")) {
      const awardId = target.name.slice(6);
      const found = findAward(awardId);
      const nextGroup = findGroup(target.value);
      if (!found || !nextGroup || found.groupEntry === nextGroup) return;
      found.groupEntry.awards = found.groupEntry.awards.filter(item => item.id !== awardId);
      nextGroup.awards.push(found.awardItem);
      statusText = "";
      statusIsError = false;
      setDirty(true);
      render();
    }
  });

  host.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    const box = event.target.closest?.("[data-add-box]");
    if (!box) return;
    event.preventDefault();
    addCandidate(box.dataset.addBox);
  });

  host.addEventListener("click", async event => {
    const addGroupBtn = event.target.closest("[data-ae-add-group]");
    if (addGroupBtn) {
      const next = { id: uid(), group: "", awards: [] };
      draft.push(next);
      statusText = "";
      statusIsError = false;
      setDirty(true);
      render();
      host.querySelector(`[data-group-name="${next.id}"]`)?.focus();
      return;
    }
    const delGroupBtn = event.target.closest("[data-ae-del-group]");
    if (delGroupBtn) {
      const groupEntry = findGroup(delGroupBtn.dataset.aeDelGroup);
      if (!groupEntry || draft.length <= 1) return;
      if (groupEntry.awards.length) {
        const ok = await dialog(
          `Удалить раздел "${groupEntry.group.trim() || "Без названия"}"?`,
          `<p>Внутри ${groupEntry.awards.length} ${awardWord(groupEntry.awards.length)}. Номинации этого раздела пропадут из бюллетеня после сохранения.</p>`,
          "Удалить"
        );
        if (!ok) return;
      }
      draft = draft.filter(item => item.id !== groupEntry.id);
      statusText = "";
      statusIsError = false;
      setDirty(true);
      render();
      return;
    }
    const addAwardBtn = event.target.closest("[data-ae-add-award]");
    if (addAwardBtn) {
      const groupEntry = findGroup(addAwardBtn.dataset.aeAddAward);
      if (!groupEntry) return;
      const created = { id: uid(), origTitle: null, title: "", candidates: [] };
      groupEntry.awards.push(created);
      openAwards.add(created.id);
      statusText = "";
      statusIsError = false;
      setDirty(true);
      render();
      host.querySelector(`[data-award-title="${created.id}"]`)?.focus();
      return;
    }
    const delAwardBtn = event.target.closest("[data-ae-del-award]");
    if (delAwardBtn) {
      const found = findAward(delAwardBtn.dataset.aeDelAward);
      if (!found) return;
      const ok = await dialog(
        `Удалить номинацию "${found.awardItem.title.trim() || "Новая номинация"}"?`,
        "<p>Она исчезнет из голосования после сохранения бюллетеня.</p>",
        "Удалить"
      );
      if (!ok) return;
      found.groupEntry.awards = found.groupEntry.awards.filter(item => item.id !== found.awardItem.id);
      openAwards.delete(found.awardItem.id);
      statusText = "";
      statusIsError = false;
      setDirty(true);
      render();
      return;
    }
    const moveAwardBtn = event.target.closest("[data-ae-move-award]");
    if (moveAwardBtn) {
      const [awardId, rawDelta] = moveAwardBtn.dataset.aeMoveAward.split(":");
      const delta = Number(rawDelta);
      const found = findAward(awardId);
      if (!found) return;
      const list = found.groupEntry.awards;
      const idx = list.indexOf(found.awardItem);
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= list.length) return;
      [list[idx], list[nextIdx]] = [list[nextIdx], list[idx]];
      statusText = "";
      statusIsError = false;
      setDirty(true);
      render();
      return;
    }
    const toggleDescBtn = event.target.closest("[data-ae-toggle-desc]");
    if (toggleDescBtn) {
      const candId = toggleDescBtn.dataset.aeToggleDesc;
      if (openDescriptions.has(candId)) openDescriptions.delete(candId);
      else openDescriptions.add(candId);
      render();
      if (openDescriptions.has(candId)) {
        host.querySelector(`[data-cand-desc$=":${candId}"]`)?.focus();
      }
      return;
    }
    const delCandBtn = event.target.closest("[data-ae-del-cand]");
    if (delCandBtn) {
      const [awardId, candId] = delCandBtn.dataset.aeDelCand.split(":");
      const found = findAward(awardId);
      if (!found) return;
      const cand = found.awardItem.candidates.find(c => c.id === candId);
      if (!cand) return;
      if (cand.origName) {
        const ok = await dialog(
          `Удалить "${cand.name.trim() || cand.origName}"?`,
          "<p>Кандидат пропадёт из этой номинации после сохранения.</p>",
          "Удалить"
        );
        if (!ok) return;
      }
      found.awardItem.candidates = found.awardItem.candidates.filter(c => c.id !== candId);
      openDescriptions.delete(candId);
      statusText = "";
      statusIsError = false;
      setDirty(true);
      render();
      return;
    }
    const addCandBtn = event.target.closest("[data-ae-add-cand]");
    if (addCandBtn) {
      addCandidate(addCandBtn.dataset.aeAddCand);
      return;
    }
    if (event.target.closest("[data-ae-export]")) {
      try {
        const payload = buildPayload();
        const blob = new Blob([JSON.stringify({ award: "ХСМ'26", nominations: payload.groups }, null, 2)], { type: "application/json" });
        const linkEl = document.createElement("a");
        linkEl.href = URL.createObjectURL(blob);
        linkEl.download = "ХСМ-26-бюллетень.json";
        linkEl.click();
        setTimeout(() => URL.revokeObjectURL(linkEl.href), 2000);
      } catch (error) {
        statusText = error.message;
        statusIsError = true;
        updateChrome();
      }
      return;
    }
    if (event.target.closest("[data-ae-reset]")) {
      if (dirty) {
        const ok = await dialog("Сбросить правки?", "<p>Все несохранённые изменения вернутся к текущей версии бюллетеня.</p>", "Сбросить");
        if (!ok) return;
      }
      draft = cloneGroups(baseData.groups);
      openDescriptions.clear();
      statusText = "";
      statusIsError = false;
      setDirty(false);
      render();
      return;
    }
    if (event.target.closest("[data-ae-save]")) {
      if (saving) return;
      let payload;
      try {
        payload = buildPayload();
      } catch (error) {
        statusText = error.message;
        statusIsError = true;
        updateChrome();
        return;
      }
      saving = true;
      statusText = "Сохраняем…";
      statusIsError = false;
      updateChrome();
      try {
        const fresh = await api("awards", { session: getSession(), data: payload });
        baseData = fresh;
        ballotVersion = Number(fresh.ballotVersion) || ballotVersion + 1;
        draft = cloneGroups(fresh.groups);
        openDescriptions.clear();
        setDirty(false);
        statusText = "Бюллетень обновлён.";
        statusIsError = false;
        onSaved?.(fresh);
        render();
      } catch (error) {
        if (error.status === 401) {
          onUnauthorized?.();
          return;
        }
        statusText = error.message;
        statusIsError = true;
        updateChrome();
      } finally {
        saving = false;
        updateChrome();
      }
    }
  });

  render();
}
