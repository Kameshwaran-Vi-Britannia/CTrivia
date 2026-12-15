import {
  onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut,
  signInWithEmailAndPassword, createUserWithEmailAndPassword,
} from 'firebase/auth';
import { auth } from './firebase.js';
import { generateQuestions } from './api.js';
import { saveGame, loadHistory } from './scores.js';
import './style.css';

// SAFETY: all text (including AI-generated questions) is added with textContent / text nodes,
// never innerHTML, so generated content cannot inject markup or script.
const root = document.getElementById('app');
const h = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((x) => x != null));
  return n;
};
const show = (...nodes) => { root.replaceChildren(...nodes); root.focus(); };
const header = () =>
  h('header', {}, h('h1', {}, 'Trivia Arena'),
    user ? h('button', { class: 'ghost', onclick: () => signOut(auth) }, 'Sign out') : null);

let user = null;

const AUTH_ERRORS = {
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/network-request-failed': 'Network error. Check your connection.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
};

function authView() {
  const err = h('p', { class: 'msg', role: 'alert' });
  const email = h('input', { id: 'email', type: 'email', autocomplete: 'email', required: true });
  const pass = h('input', { id: 'pass', type: 'password', autocomplete: 'current-password', minlength: '6', required: true });
  const run = async (fn) => {
    err.textContent = '';
    try { await fn(); } catch (e) { err.textContent = AUTH_ERRORS[e.code] || 'Sign-in failed. Try again.'; }
  };
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); run(() => signInWithEmailAndPassword(auth, email.value, pass.value)); } },
    h('label', { for: 'email' }, 'Email'), email,
    h('label', { for: 'pass' }, 'Password'), pass,
    h('div', { class: 'row' },
      h('button', { type: 'submit' }, 'Sign in'),
      h('button', { type: 'button', class: 'ghost', onclick: () => form.reportValidity() && run(() => createUserWithEmailAndPassword(auth, email.value, pass.value)) }, 'Create account')));
  show(header(), h('section', {},
    h('h2', {}, 'Sign in to play'), form,
    h('button', { class: 'ghost wide', onclick: () => run(() => signInWithPopup(auth, new GoogleAuthProvider())) }, 'Continue with Google'),
    err));
}

const select = (id, opts, def) =>
  h('select', { id }, opts.map((o) => h('option', { value: o, selected: o === def }, String(o))));

function setupView(msg = '', prefill = '') {
  const topic = h('input', { id: 'topic', minlength: '2', maxlength: '60', required: true, value: prefill, placeholder: 'e.g. Indian cricket, the solar system' });
  const diff = select('diff', ['easy', 'medium', 'hard'], 'medium');
  const count = h('input', { id: 'count', type: 'number', min: '1', max: '10', value: '5', inputmode: 'numeric', required: true });
  const status = h('p', { class: 'msg', role: 'status', 'aria-live': 'polite' }, msg);
  const go = h('button', { type: 'submit' }, 'Start game');
  const history = h('ul', { class: 'history' }, h('li', {}, 'Loading history…'));
  const stats = h('p', { class: 'meta' });

  const form = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      const n = Number(count.value);
      if (!Number.isInteger(n) || n < 1 || n > 10) { status.textContent = 'Choose 1 to 10 questions.'; return; }
      go.disabled = true;
      status.textContent = 'Writing your questions. This can take up to 30 seconds.';
      try {
        const questions = await generateQuestions(user, { topic: topic.value, difficulty: diff.value, count: n });
        playView({ topic: topic.value.trim(), difficulty: diff.value, questions });
      } catch (err) {
        setupView(err.message, topic.value);
      }
    },
  },
    h('label', { for: 'topic' }, 'Topic'), topic,
    h('div', { class: 'row' },
      h('div', {}, h('label', { for: 'diff' }, 'Difficulty'), diff),
      h('div', {}, h('label', { for: 'count' }, 'Questions'), count)),
    go, status);

  show(header(), h('section', {}, h('h2', {}, 'New game'), form),
    h('section', {}, h('h2', {}, 'Recent games'), stats, history));

  loadHistory(user.uid)
    .then((list) => {
      history.replaceChildren(...(list.length
        ? list.map((g) => h('li', {}, `${g.topic}, ${g.difficulty}: ${g.score}/${g.total}`))
        : [h('li', {}, 'No games yet. Play one above.')]));
      const asked = list.reduce((a, g) => a + g.total, 0);
      if (asked) {
        const pct = (g) => Math.round((100 * g.score) / g.total);
        stats.textContent = `Last ${list.length} games: ${Math.round((100 * list.reduce((a, g) => a + g.score, 0)) / asked)}% correct, best ${Math.max(...list.map(pct))}%`;
      }
    })
    .catch(() => history.replaceChildren(h('li', {}, 'Could not load history.')));
}

function playView(g) {
  let i = 0, score = 0;
  const missed = [];
  const n = g.questions.length;
  const step = () => {
    const q = g.questions[i];
    let locked = false;
    const fb = h('p', { class: 'fb', role: 'status', 'aria-live': 'polite' });
    const next = h('button', { hidden: true, onclick: () => (++i < n ? step() : resultView(g, score, missed)) },
      i === n - 1 ? 'See score' : 'Next question');
    const btns = q.options.map((text, idx) => h('button', {
      class: 'opt',
      onclick: () => {
        if (locked) return;
        locked = true;
        if (idx === q.answer) score++; else missed.push({ q, picked: idx });
        btns.forEach((b, j) => {
          b.disabled = true;
          if (j === q.answer) b.classList.add('right');
          else if (j === idx) b.classList.add('wrong');
        });
        fb.textContent = `${idx === q.answer ? 'Correct.' : 'Not quite.'} ${q.explanation}`;
        next.hidden = false;
        next.focus();
      },
    }, text));
    show(header(), h('section', {},
      h('p', { class: 'meta' }, `Question ${i + 1} of ${n}`),
      h('h2', {}, q.question), h('div', { class: 'opts' }, btns), fb, next));
  };
  step();
}

async function resultView(g, score, missed = []) {
  const total = g.questions.length;
  const st = h('p', { role: 'status', 'aria-live': 'polite' }, 'Saving your score…');
  const review = missed.length
    ? h('section', {}, h('h2', {}, `Review: ${missed.length} to revisit`),
        h('ol', { class: 'review' }, missed.map(({ q, picked }) => h('li', {},
          h('strong', {}, q.question),
          h('div', { class: 'wrong-a' }, `Your answer: ${q.options[picked]}`),
          h('div', { class: 'right-a' }, `Correct: ${q.options[q.answer]}`),
          h('div', { class: 'meta' }, q.explanation)))))
    : h('p', { class: 'meta' }, 'Perfect round. Nothing to review.');
  show(header(), h('section', {},
    h('h2', {}, 'Final score'), h('p', { class: 'score' }, `${score}/${total}`),
    h('p', {}, `${g.topic}, ${g.difficulty}`), st,
    h('button', { onclick: () => setupView('', g.topic) }, 'Play again')), review);
  try {
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 8000));
    await Promise.race([saveGame(user.uid, { topic: g.topic, difficulty: g.difficulty, total, score }), timeout]);
    st.textContent = 'Score saved to your history.';
  } catch (e) {
    st.textContent = e.message === 'slow'
      ? 'Saving is slow. It may be lost if you close this tab before reconnecting.'
      : 'Could not save this score. Check your connection and sign-in.';
  }
}

onAuthStateChanged(auth, (u) => { user = u; u ? setupView() : authView(); });
