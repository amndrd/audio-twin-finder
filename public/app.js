const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const form = $('#form');

// ---- Listes déroulantes -------------------------------------------------------

const SIGNS = [
  ['Aries', 'Bélier'], ['Taurus', 'Taureau'], ['Gemini', 'Gémeaux'], ['Cancer', 'Cancer'],
  ['Leo', 'Lion'], ['Virgo', 'Vierge'], ['Libra', 'Balance'], ['Scorpio', 'Scorpion'],
  ['Sagittarius', 'Sagittaire'], ['Capricorn', 'Capricorne'], ['Aquarius', 'Verseau'], ['Pisces', 'Poissons'],
];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const NOT_COUNTRIES = new Set(['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ', 'AC', 'CP', 'DG', 'EA', 'IC', 'TA', 'CQ']);

function countries() {
  const fr = new Intl.DisplayNames(['fr'], { type: 'region', fallback: 'none' });
  const list = [];
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    if (NOT_COUNTRIES.has(code)) continue;
    try { const name = fr.of(code); if (name && name !== code) list.push([code, name]); } catch {}
  }
  return list.sort((x, y) => x[1].localeCompare(y[1], 'fr'));
}

function fill(select, options, placeholder) {
  select.innerHTML = `<option value="">${placeholder}</option>` +
    options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
}

const COUNTRIES = countries();
$$('[data-countries]').forEach((s) => fill(s, COUNTRIES, 'Choisir…'));
$$('[data-signs]').forEach((s) => fill(s, SIGNS, 'Choisir…'));
$$('[data-months]').forEach((s) => fill(s, MONTHS.map((m, i) => [i + 1, m]), 'Mois'));

// pays par défaut pour "Toi" d'après la langue du navigateur (fr-BE → BE)
const region = navigator.language?.split('-')[1]?.toUpperCase();
if (region && COUNTRIES.some(([c]) => c === region)) form.elements['self.countryCode'].value = region;

// ---- Étape 1 : lire la carte --------------------------------------------------

function show(el, text, kind = 'error') {
  el.textContent = text;
  el.className = `msg ${kind}`;
  el.hidden = !text;
}

function openSteps() {
  $('#step-twin').hidden = false;
  $('#step-self').hidden = false;
}

function setField(name, value) {
  if (value !== null && value !== undefined) form.elements[name].value = value;
}

$('#read').addEventListener('click', async () => {
  const msg = $('#read-msg');
  const url = form.elements.url.value.trim();
  if (!url) return show(msg, 'Colle d\'abord le lien de ta story.');
  const btn = $('#read');
  btn.disabled = true; btn.textContent = '…';
  show(msg, '');
  try {
    const res = await fetch('/api/parse', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }),
    });
    const data = await res.json();
    if (!res.ok) {
      show(msg, data.error);
      if (data.manual) openSteps();
      return;
    }
    const c = data.card;
    setField('twin.city', c.city);
    setField('twin.countryCode', c.countryCode);
    setField('twin.age', c.age);
    setField('twin.sign', c.sign);
    setField('twin.listens', c.listens);
    setField('twin.joinedMonth', c.joinedMonth);
    setField('twin.joinedYear', c.joinedYear);
    setField('overlap', c.overlap);
    const img = $('#card-img');
    img.src = c.image; img.alt = 'Ta carte Audio Twin'; img.hidden = false;
    img.onerror = () => { img.hidden = true; };
    show(msg, c.complete ? 'Carte lue ✅' : 'Carte lue en partie : complète les champs vides.', c.complete ? 'ok' : 'error');
    openSteps();
  } catch {
    show(msg, 'Connexion impossible. Remplis les infos à la main.');
    openSteps();
  } finally {
    btn.disabled = false; btn.textContent = 'Lire';
  }
});

// ---- Étape 3 : inscription ----------------------------------------------------

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#submit-msg');
  const v = (name) => form.elements[name].value.trim();
  const payload = {
    url: v('url'),
    twin: {
      city: v('twin.city'), countryCode: v('twin.countryCode'), age: v('twin.age'), sign: v('twin.sign'),
      listens: v('twin.listens'), joinedMonth: v('twin.joinedMonth'), joinedYear: v('twin.joinedYear'),
    },
    self: {
      city: v('self.city'), countryCode: v('self.countryCode'), age: v('self.age'), sign: v('self.sign'),
      listens: v('self.listens'), joinedMonth: v('self.joinedMonth'), joinedYear: v('self.joinedYear'),
    },
    overlap: v('overlap'),
    contact: v('contact'),
    email: v('email'),
    adult: form.elements.adult.checked,
    consent: form.elements.consent.checked,
  };
  const btn = $('#submit');
  btn.disabled = true;
  show(msg, '');
  try {
    const res = await fetch('/api/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) return show(msg, data.error);
    form.hidden = true;
    $('#done').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch {
    show(msg, 'Connexion impossible, réessaie.');
  } finally {
    btn.disabled = false;
  }
});
