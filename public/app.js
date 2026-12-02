const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const form = $('#form');

// ---- Listes déroulantes -------------------------------------------------------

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

function showImage(sel, src, alt) {
  const img = $(sel);
  if (!src) { img.hidden = true; return; }
  img.src = src; img.alt = alt; img.hidden = false;
  img.onerror = () => { img.hidden = true; };
}

async function readLink(url) {
  const res = await fetch('/api/parse', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }),
  });
  const data = await res.json();
  return res.ok ? { card: data.card } : { error: data.error, manual: data.manual };
}

$('#read').addEventListener('click', async () => {
  const msg = $('#read-msg');
  const url = form.elements.url.value.trim();
  const connectUrl = form.elements.connectUrl.value.trim();
  if (!url || !connectUrl) return show(msg, 'Colle d\'abord tes deux liens.');
  if (url === connectUrl) return show(msg, 'Les deux liens sont identiques : il en faut un par écran.');
  const btn = $('#read');
  btn.disabled = true; btn.textContent = 'Lecture…';
  show(msg, '');
  try {
    let [a, b] = await Promise.all([readLink(url), readLink(connectUrl)]);
    // Liens collés dans le mauvais ordre : on les inverse
    if (a.card?.kind === 'connection' && b.card?.kind === 'card') {
      [a, b] = [b, a];
      form.elements.url.value = connectUrl; form.elements.connectUrl.value = url;
    }
    const errors = [];
    if (a.error) errors.push(`Carte : ${a.error}`);
    if (b.error) errors.push(`How We're Connected : ${b.error}`);
    if (a.card && a.card.kind !== 'card') errors.push('Le premier lien ne ressemble pas à une carte Audio Twin.');
    if (b.card && b.card.kind !== 'connection') errors.push('Le deuxième lien ne ressemble pas à l\'écran How We\'re Connected.');
    if (a.card?.sharer && b.card?.sharer && a.card.sharer !== b.card.sharer) errors.push('Ces deux liens ne viennent pas du même compte Spotify.');

    if (a.card) {
      setField('twin.countryCode', a.card.countryCode);
      setField('twin.age', a.card.age);
      showImage('#card-img', a.card.image, 'Ta carte Audio Twin');
    }
    if (b.card?.artists) {
      setField('artist1', b.card.artists[0]);
      setField('artist2', b.card.artists[1]);
      showImage('#connect-img', b.card.image, 'Ton écran How We\'re Connected');
    }
    if (errors.length) {
      show(msg, errors.join(' '));
      if (a.card || b.card || a.manual || b.manual) openSteps();
      return;
    }
    show(msg, 'Liens lus ✅', 'ok');
    openSteps();
  } catch {
    show(msg, 'Connexion impossible. Remplis les infos à la main.');
    openSteps();
  } finally {
    btn.disabled = false; btn.textContent = 'Lire mes liens';
  }
});

// ---- Étape 3 : inscription ----------------------------------------------------

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#submit-msg');
  const v = (name) => form.elements[name].value.trim();
  const payload = {
    url: v('url'),
    connectUrl: v('connectUrl'),
    profileUrl: v('profileUrl'),
    twin: { countryCode: v('twin.countryCode'), age: v('twin.age') },
    artists: [v('artist1'), v('artist2')],
    self: { countryCode: v('self.countryCode'), age: v('self.age') },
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
