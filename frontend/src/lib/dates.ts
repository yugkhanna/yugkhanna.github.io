const inUtc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });

const month = inUtc({ month: "long" });
const monthAndYear = inUtc({ month: "long", year: "numeric" });

/** "2026-12-14" becomes "14 Dec 2026". */
export function formatDay(date: string) {
  const [year = "", , day = ""] = date.split("-");
  // Cut by hand, because British dates shorten September to "Sept".
  return `${String(Number(day))} ${month.format(new Date(date)).slice(0, 3)} ${year}`;
}

/** Counts months, so two dates can be compared. */
const monthNumber = (date: string) => {
  const [year = 0, monthOfYear = 1] = date.split("-").map(Number);
  return year * 12 + monthOfYear - 1;
};

/**
 * The months with no post between two posts, newest first. December carries its year, so a reader
 * scrolling down sees each year go by.
 */
export function quietMonths(newer: string, older: string): string[] {
  const names = [];
  for (let n = monthNumber(newer) - 1; n > monthNumber(older); n--) {
    const date = new Date(Date.UTC(Math.floor(n / 12), n % 12));
    names.push((n % 12 === 11 ? monthAndYear : month).format(date));
  }
  return names;
}
