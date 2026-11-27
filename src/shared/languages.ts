// Language codes (ISO 639-1 and -2, as players and subtitle sites use them) to names.

const LANGUAGES: Record<string, string> = {
  en: 'English', eng: 'English', fr: 'French', fre: 'French', fra: 'French', de: 'German', ger: 'German', deu: 'German',
  es: 'Spanish', spa: 'Spanish', it: 'Italian', ita: 'Italian', pt: 'Portuguese', por: 'Portuguese', ru: 'Russian', rus: 'Russian',
  ja: 'Japanese', jpn: 'Japanese', ko: 'Korean', kor: 'Korean', zh: 'Chinese', chi: 'Chinese', zho: 'Chinese', hi: 'Hindi', hin: 'Hindi',
  pl: 'Polish', pol: 'Polish', nl: 'Dutch', dut: 'Dutch', nld: 'Dutch', ar: 'Arabic', ara: 'Arabic', tr: 'Turkish', tur: 'Turkish',
  sv: 'Swedish', swe: 'Swedish', uk: 'Ukrainian', ukr: 'Ukrainian', cs: 'Czech', cze: 'Czech', ces: 'Czech', hu: 'Hungarian', hun: 'Hungarian',
};

/** "English", or the code itself for a language without a name here. */
export function languageName(code: string): string {
  return LANGUAGES[code.toLowerCase()] ?? (code || 'Unknown');
}

