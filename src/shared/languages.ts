// Language codes (ISO 639-1 and -2, as players and subtitle sites use them) to names.

const LANGUAGES: Record<string, string> = {
  en: 'English', eng: 'English', fr: 'French', fre: 'French', fra: 'French', de: 'German', ger: 'German', deu: 'German',
  es: 'Spanish', spa: 'Spanish', it: 'Italian', ita: 'Italian', pt: 'Portuguese', por: 'Portuguese', ru: 'Russian', rus: 'Russian',
  ja: 'Japanese', jpn: 'Japanese', ko: 'Korean', kor: 'Korean', zh: 'Chinese', chi: 'Chinese', zho: 'Chinese', hi: 'Hindi', hin: 'Hindi',
  pl: 'Polish', pol: 'Polish', nl: 'Dutch', dut: 'Dutch', nld: 'Dutch', ar: 'Arabic', ara: 'Arabic', tr: 'Turkish', tur: 'Turkish',
  sv: 'Swedish', swe: 'Swedish', uk: 'Ukrainian', ukr: 'Ukrainian', cs: 'Czech', cze: 'Czech', ces: 'Czech', hu: 'Hungarian', hun: 'Hungarian',
  bg: 'Bulgarian', bul: 'Bulgarian', sk: 'Slovak', slo: 'Slovak', slk: 'Slovak', sl: 'Slovenian', slv: 'Slovenian', ro: 'Romanian', rum: 'Romanian', ron: 'Romanian',
  el: 'Greek', gre: 'Greek', ell: 'Greek', he: 'Hebrew', heb: 'Hebrew', fi: 'Finnish', fin: 'Finnish', da: 'Danish', dan: 'Danish',
  no: 'Norwegian', nor: 'Norwegian', nb: 'Norwegian', nob: 'Norwegian', hr: 'Croatian', hrv: 'Croatian', sr: 'Serbian', srp: 'Serbian', scc: 'Serbian',
  bs: 'Bosnian', bos: 'Bosnian', mk: 'Macedonian', mac: 'Macedonian', mkd: 'Macedonian', sq: 'Albanian', alb: 'Albanian', sqi: 'Albanian',
  et: 'Estonian', est: 'Estonian', lv: 'Latvian', lav: 'Latvian', lt: 'Lithuanian', lit: 'Lithuanian', is: 'Icelandic', ice: 'Icelandic', isl: 'Icelandic',
  ca: 'Catalan', cat: 'Catalan', eu: 'Basque', baq: 'Basque', eus: 'Basque', gl: 'Galician', glg: 'Galician',
  id: 'Indonesian', ind: 'Indonesian', ms: 'Malay', may: 'Malay', msa: 'Malay', vi: 'Vietnamese', vie: 'Vietnamese', th: 'Thai', tha: 'Thai',
  fa: 'Persian', per: 'Persian', fas: 'Persian', bn: 'Bengali', ben: 'Bengali', ta: 'Tamil', tam: 'Tamil', te: 'Telugu', tel: 'Telugu',
  ml: 'Malayalam', mal: 'Malayalam', ur: 'Urdu', urd: 'Urdu',
  // OpenSubtitles' own codes.
  pob: 'Portuguese (Brazil)', zht: 'Chinese (Traditional)', zhe: 'Chinese (bilingual)', spl: 'Spanish (Latin America)',
};

/** "English", or the code itself for a language without a name here. */
export function languageName(code: string): string {
  return LANGUAGES[code.toLowerCase()] ?? (code || 'Unknown');
}

