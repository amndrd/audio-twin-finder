// Normalisation des textes, villes, pays et signes pour comparer des cartes
// écrites par Spotify (en anglais) avec ce que tapent les utilisateurs.

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

export const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

/** minuscules, sans accents, uniquement lettres/chiffres séparés par un espace */
export function norm(s = '') {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/[øœ]/g, 'o').replace(/æ/g, 'ae').replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Nom d'artiste comparable : comme norm() mais garde les lettres de tous les alphabets (BTS, 米津玄師…). */
export function normArtist(s = '') {
  return String(s ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function normSign(s) {
  const n = norm(s);
  return SIGNS.find((x) => x.toLowerCase() === n) ?? null;
}

export function monthIndex(s) {
  const n = norm(s);
  const i = MONTHS.findIndex((m) => m === n || m.slice(0, 3) === n);
  return i === -1 ? null : i + 1;
}

// Spotify écrit les villes en anglais (lang=en). Les utilisateurs francophones
// tapent souvent le nom français : petite table d'équivalences.
const CITY_ALIASES = {
  bruxelles: 'brussels', brussel: 'brussels', 'bruxelles ville': 'brussels',
  anvers: 'antwerp', antwerpen: 'antwerp', gand: 'ghent', gent: 'ghent',
  luik: 'liege', louvain: 'leuven', brugge: 'bruges', namen: 'namur',
  londres: 'london', moscou: 'moscow', varsovie: 'warsaw', cracovie: 'krakow',
  lisbonne: 'lisbon', copenhague: 'copenhagen', vienne: 'vienna', wien: 'vienna',
  munchen: 'munich', koln: 'cologne', milano: 'milan', roma: 'rome',
  napoli: 'naples', torino: 'turin', firenze: 'florence', venise: 'venice',
  venezia: 'venice', athenes: 'athens', 'le caire': 'cairo', alger: 'algiers',
  pekin: 'beijing', geneve: 'geneva', genf: 'geneva', bale: 'basel',
  barcelone: 'barcelona', sevilla: 'seville', 'la haye': 'the hague',
  'den haag': 'the hague', praha: 'prague', bucarest: 'bucharest',
  edimbourg: 'edinburgh', tanger: 'tangier', marrakech: 'marrakesh', fes: 'fez',
  bakou: 'baku', tbilissi: 'tbilisi', erevan: 'yerevan', mexico: 'mexico city',
  'new york city': 'new york', nyc: 'new york', quebec: 'quebec city',
  francfort: 'frankfurt', hambourg: 'hamburg', 'saint petersbourg': 'saint petersburg',
  'st petersburg': 'saint petersburg', dusseldorf: 'dusseldorf', belgrad: 'belgrade',
};

export function normCity(s) {
  const n = norm(s);
  return CITY_ALIASES[n] ?? n;
}

// ---- Pays -------------------------------------------------------------------

const NOT_COUNTRIES = new Set(['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ', 'AC', 'CP', 'DG', 'EA', 'IC', 'TA', 'CQ']);
const enNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

let REGION_CODES = null;
/** Tous les codes pays ISO 3166-1 alpha-2 connus du moteur Intl. */
export function regionCodes() {
  if (REGION_CODES) return REGION_CODES;
  REGION_CODES = [];
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      if (NOT_COUNTRIES.has(code)) continue;
      try {
        const name = enNames.of(code);
        if (name && name !== code) REGION_CODES.push(code);
      } catch { /* code invalide */ }
    }
  }
  return REGION_CODES;
}

function normCountry(s) {
  return norm(s).replace(/\b(and|the|of|sar|china)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

const COUNTRY_ALIASES = {
  turkey: 'TR', turkiye: 'TR', 'czech republic': 'CZ', usa: 'US', 'united states america': 'US',
  uk: 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB',
  russia: 'RU', 'south korea': 'KR', korea: 'KR', 'ivory coast': 'CI',
  'dr congo': 'CD', 'democratic republic congo': 'CD', 'republic congo': 'CG',
  vietnam: 'VN', macedonia: 'MK', swaziland: 'SZ', burma: 'MM', myanmar: 'MM',
  'cape verde': 'CV', palestine: 'PS', macau: 'MO', macao: 'MO', taiwan: 'TW',
  bosnia: 'BA', 'hong kong': 'HK', 'the netherlands': 'NL', holland: 'NL',
};

let NAME_TO_CODE = null;
/** "Azerbaijan" -> "AZ". Renvoie null si inconnu. */
export function countryToCode(name) {
  if (!name) return null;
  if (/^[A-Z]{2}$/.test(String(name).trim())) return String(name).trim();
  if (!NAME_TO_CODE) {
    NAME_TO_CODE = new Map();
    for (const code of regionCodes()) NAME_TO_CODE.set(normCountry(enNames.of(code)), code);
    // "Congo - Kinshasa" -> aussi "congo kinshasa"
  }
  const n = normCountry(name);
  return COUNTRY_ALIASES[n] ?? COUNTRY_ALIASES[norm(name)] ?? NAME_TO_CODE.get(n) ?? null;
}

export function countryName(code) {
  try { return code ? enNames.of(code) ?? null : null; } catch { return null; }
}
