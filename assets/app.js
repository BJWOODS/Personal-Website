import { initXrBackground } from './xr-bg.js?v=20260214';

const state = {
  route: 'home',
  soundOn: false,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function setRoute(route) {
  state.route = route;
  document.body.dataset.route = route;

  // nav state
  $$('.nav__btn').forEach((btn) => {
    const active = btn.dataset.route === route;
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });

  // views
  $$('.view').forEach((view) => {
    const isActive = view.dataset.view === route;
    view.classList.toggle('view--active', isActive);
  });

  // update URL hash (deep link)
  const hash = route === 'home' ? '#home' : '#selected-works';
  if (location.hash !== hash) history.replaceState(null, '', hash);

  // notify WebGL
  window.dispatchEvent(new CustomEvent('routechange', { detail: { route } }));

  // audio behavior: attempt to play when entering works; handle autoplay restrictions
  if (route === 'works') tryAutoPlay();
  if (route !== 'works') stopAudio();
}

function stopAudio(){
  const audio = $('#works-audio');
  if (!audio) return;
  audio.pause();
  state.soundOn = false;
  document.body.dataset.sound = 'off';
  const label = $('[data-sound-label]');
  if (label) label.textContent = 'Sound: Off';
}

async function tryAutoPlay(){
  const audio = $('#works-audio');
  if (!audio) return;

  // If user already enabled sound, keep it playing
  if (state.soundOn) return;

  try{
    audio.volume = 0.0;
    await audio.play();

    // Autoplay succeeded: fade in gently
    state.soundOn = true;
    document.body.dataset.sound = 'on';
    const label = $('[data-sound-label]');
    if (label) label.textContent = 'Sound: On';

    const hint = $('[data-sound-hint]');
    if (hint) hint.style.display = 'none';

    const fadeMs = 900;
    const steps = 18;
    for (let i = 0; i <= steps; i++){
      audio.volume = (i / steps) * 0.35;
      await new Promise(r => setTimeout(r, fadeMs / steps));
    }
  } catch (e){
    // Autoplay blocked (common). Keep hint visible.
    const hint = $('[data-sound-hint]');
    if (hint) hint.style.display = 'block';
  }
}

async function toggleSound(){
  const audio = $('#works-audio');
  if (!audio) return;

  if (state.soundOn){
    stopAudio();
    const hint = $('[data-sound-hint]');
    if (hint) hint.style.display = 'block';
    return;
  }

  try{
    audio.volume = 0.35;
    await audio.play();
    state.soundOn = true;
    document.body.dataset.sound = 'on';
    const label = $('[data-sound-label]');
    if (label) label.textContent = 'Sound: On';

    const hint = $('[data-sound-hint]');
    if (hint) hint.style.display = 'none';
  } catch (e){
    const hint = $('[data-sound-hint]');
    if (hint) hint.style.display = 'block';
  }
}

function wireUI(){
  // nav
  $$('.nav__btn').forEach((btn) => {
    btn.addEventListener('click', () => setRoute(btn.dataset.route));
  });

  // sound
  const soundBtn = $('[data-sound-toggle]');
  if (soundBtn) soundBtn.addEventListener('click', toggleSound);

  // initial route via hash
  const hash = (location.hash || '#home').toLowerCase();
  if (hash.includes('selected')) setRoute('works');
  else setRoute('home');
}

function main(){
  wireUI();
  initXrBackground(document.getElementById('xr-canvas'));
}

main();
