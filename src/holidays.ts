// Dutch public holidays, worked out per year (no feed needed): fixed dates
// plus the ones that move with Easter.
function easter(year: number): Date {
  // Anonymous Gregorian algorithm.
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const plus = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);
const cache = new Map<number, Set<string>>();

function holidays(year: number): Set<string> {
  let set = cache.get(year);
  if (set) return set;
  const e = easter(year);
  // King's Day moves to the 26th when the 27th is a Sunday.
  const kings = new Date(Date.UTC(year, 3, 27));
  if (kings.getUTCDay() === 0) kings.setUTCDate(26);
  set = new Set([
    `${year}-01-01`, // New Year's Day
    iso(e), iso(plus(e, 1)), // Easter Sunday and Monday
    iso(kings),
    `${year}-05-05`, // Liberation Day
    iso(plus(e, 39)), // Ascension Day
    iso(plus(e, 49)), iso(plus(e, 50)), // Whit Sunday and Monday
    `${year}-12-25`, `${year}-12-26`, // Christmas
  ]);
  cache.set(year, set);
  return set;
}

// A weekend or a Dutch public holiday, for "YYYY-MM-DD".
export function isDayOff(ymd: string): boolean {
  const day = new Date(`${ymd}T12:00:00Z`).getUTCDay();
  return day === 0 || day === 6 || holidays(Number(ymd.slice(0, 4))).has(ymd);
}
