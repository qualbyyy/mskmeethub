'use strict';

const ns = 'http://www.w3.org/2000/svg';
const clockFace = document.getElementById('doomsdaleTicks');
const wave = document.getElementById('doomsdaleWaveRing');
const hourHand = document.getElementById('ddHourHand');
const minuteHand = document.getElementById('ddMinuteHand');
const secondHand = document.getElementById('ddSecondHand');
const eventWindow = document.getElementById('event');
const replay = document.getElementById('replay');
const skip = document.getElementById('skip');
const finale = document.getElementById('finale');
const finaleTitle = document.getElementById('finaleTitle');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const dateLabel = '27 ДЕК 2026';
let countdown;
let finaleDelay;
let opener;

for (let i = 0; i < 60; i += 1) {
  const rad = ((i * 6 - 90) * Math.PI) / 180;
  const isQuarter = i % 15 === 0;
  const isHour = i % 5 === 0;
  const outerRadius = 278;
  const innerRadius = isQuarter ? 242 : (isHour ? 248 : 262);
  const mark = document.createElementNS(ns, 'line');
  mark.setAttribute('x1', (300 + Math.cos(rad) * outerRadius).toFixed(1));
  mark.setAttribute('y1', (300 + Math.sin(rad) * outerRadius).toFixed(1));
  mark.setAttribute('x2', (300 + Math.cos(rad) * innerRadius).toFixed(1));
  mark.setAttribute('y2', (300 + Math.sin(rad) * innerRadius).toFixed(1));
  mark.setAttribute('stroke', isQuarter ? '#4f8cff' : (isHour ? '#eef4ff' : 'rgba(147, 197, 253, 0.42)'));
  mark.setAttribute('stroke-width', isQuarter ? '4' : (isHour ? '2.8' : '1.2'));
  clockFace.append(mark);
}

function renderFlapString(id, text, dim = false) {
  const row = document.getElementById(id);
  if (row.dataset.last === text) return;
  row.dataset.last = text;
  row.replaceChildren(...Array.from(text, character => {
    const cell = document.createElement('span');
    const separator = character === ':' || character === ' ';
    cell.className = 'flap-cell' + (separator ? ' is-sep' : (dim ? ' is-dim' : ''));
    cell.textContent = character === ' ' ? '\u00a0' : character;
    return cell;
  }));
}

function renderWave(time) {
  let path = '';
  for (let i = 0; i <= 72; i += 1) {
    const angle = i * Math.PI * 2 / 72;
    const radius = 216 + Math.sin(angle * 7 + time * 1.4) * 8.25
      + Math.cos(angle * 13 - time * 2.1) * 6.75;
    const x = (300 + Math.cos(angle) * radius).toFixed(1);
    const y = (300 + Math.sin(angle) * radius).toFixed(1);
    path += (i === 0 ? 'M ' : ' L ') + x + ' ' + y;
  }
  wave.setAttribute('d', path + ' Z');
}

function renderClock(secondsLeft) {
  const exact = 14 * 3600 - secondsLeft;
  const seconds = Math.floor(exact);
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
  renderFlapString('flapNowTime', time);
  renderFlapString('flapRemTime', `000:00:00:${String(Math.ceil(secondsLeft)).padStart(2, '0')}`);
  hourHand.setAttribute('transform', `rotate(${(exact % 43200) / 120} 300 300)`);
  minuteHand.setAttribute('transform', `rotate(${(exact % 3600) / 10} 300 300)`);
  secondHand.setAttribute('transform', `rotate(${(exact % 60) * 6} 300 300)`);
  renderWave(reducedMotion.matches ? 0 : (10 - secondsLeft) * 2.8);
}

function revealFinale() {
  finale.hidden = false;
  finale.classList.add('visible');
  eventWindow.inert = true;
  finaleTitle.focus();
}

function showFinale() {
  clearInterval(countdown);
  clearTimeout(finaleDelay);
  renderClock(0);
  if (reducedMotion.matches) {
    revealFinale();
    return;
  }
  eventWindow.classList.add('exploded');
  finaleDelay = setTimeout(revealFinale, 440);
}

function restoreEvent() {
  clearInterval(countdown);
  clearTimeout(finaleDelay);
  finale.hidden = true;
  finale.classList.remove('visible');
  eventWindow.inert = false;
  eventWindow.classList.remove('exploded');
  replay.disabled = false;
  renderClock(10);
  opener?.focus();
}

renderFlapString('flapNowDate', dateLabel);
renderFlapString('flapTargetDate', dateLabel, true);
renderClock(10);
replay.hidden = false;
replay.addEventListener('click', () => {
  clearInterval(countdown);
  replay.disabled = true;
  opener = replay;
  const end = performance.now() + 10000;
  renderClock(10);
  countdown = setInterval(() => {
    const secondsLeft = Math.max(0, (end - performance.now()) / 1000);
    renderClock(secondsLeft);
    if (secondsLeft === 0) showFinale();
  }, 75);
});
skip.addEventListener('click', event => {
  event.preventDefault();
  opener = skip;
  showFinale();
});
document.getElementById('back').addEventListener('click', restoreEvent);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !finale.hidden) restoreEvent();
});
