'use strict';

const ns = 'http://www.w3.org/2000/svg';
const ticks = document.getElementById('doomsdaleTicks');
const readout = document.getElementById('readout');
const replay = document.getElementById('replay');
const finaleTitle = document.getElementById('finaleTitle');
const scene = document.querySelector('.event');
const hourHand = document.getElementById('ddHourHand');
const minuteHand = document.getElementById('ddMinuteHand');
const secondHand = document.getElementById('ddSecondHand');
let countdown;

for (let minute = 0; minute < 60; minute += 1) {
  const major = minute % 5 === 0;
  const mark = document.createElementNS(ns, 'line');
  mark.setAttribute('x1', '300');
  mark.setAttribute('x2', '300');
  mark.setAttribute('y1', '24');
  mark.setAttribute('y2', major ? '46' : '34');
  mark.setAttribute('stroke', major ? '#b2d1ff' : '#557caf');
  mark.setAttribute('stroke-width', major ? '2.6' : '1.3');
  mark.setAttribute('transform', `rotate(${minute * 6} 300 300)`);
  ticks.append(mark);
}

function renderClock(secondsLeft) {
  const elapsed = 14 * 3600 - secondsLeft;
  hourHand.setAttribute('transform', `rotate(${elapsed / 120} 300 300)`);
  minuteHand.setAttribute('transform', `rotate(${elapsed / 10} 300 300)`);
  secondHand.setAttribute('transform', `rotate(${elapsed * 6} 300 300)`);
  readout.textContent = `00:00:${String(secondsLeft).padStart(2, '0')}`;
}

renderClock(0);
replay.hidden = false;
replay.addEventListener('click', () => {
  clearInterval(countdown);
  scene.classList.remove('reveal');
  replay.disabled = true;
  const end = performance.now() + 10000;
  renderClock(10);
  countdown = setInterval(() => {
    const secondsLeft = Math.max(0, Math.ceil((end - performance.now()) / 1000));
    renderClock(secondsLeft);
    if (secondsLeft !== 0) return;
    clearInterval(countdown);
    replay.disabled = false;
    scene.classList.add('reveal');
    finaleTitle.focus();
  }, 100);
});
