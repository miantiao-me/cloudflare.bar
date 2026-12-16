const chinese = (locale: string) => /^zh(?:$|[-_])/i.test(locale);
let zh = typeof navigator !== "undefined" && chinese(navigator.language);
export const t = (en: string, cn: string) => (zh ? cn : en);

export async function syncLanguage() {
  try {
    if (!(await $metrix.caniuse("app.locale"))) return;
    const locale = await $metrix.system("app.locale");
    if (locale && chinese(locale) !== zh) {
      zh = chinese(locale);
      $metrix.invalidate();
    }
  } catch {}
}

export function count(n: number | undefined) {
  if (n === undefined || !Number.isFinite(n)) return "—";
  if (n < 10000) return String(Math.round(n));
  if (zh) return n >= 1e8 ? +(n / 1e8).toFixed(2) + "亿" : +(n / 1e4).toFixed(2) + "万";
  if (n >= 1e9) return +(n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return +(n / 1e6).toFixed(2) + "M";
  return +(n / 1e3).toFixed(1) + "K";
}

export function bytes(n: number | undefined) {
  if (n === undefined || !Number.isFinite(n)) return "—";
  if (n < 1000) return n + " B";
  const unit = n >= 1e12 ? 4 : n >= 1e9 ? 3 : n >= 1e6 ? 2 : 1;
  return (n / 1000 ** unit).toFixed(1) + " " + ["B", "KB", "MB", "GB", "TB"][unit];
}

const pad = (v: number) => String(v).padStart(2, "0");
export function calendar(ms: number, utc = false) {
  const d = new Date(ms);
  const month = utc ? d.getUTCMonth() : d.getMonth();
  const date = utc ? d.getUTCDate() : d.getDate();
  return zh
    ? month + 1 + "月" + date + "日"
    : "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[month] + " " + date;
}
export function clockTime(ms: number) {
  const d = new Date(ms);
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
}
export function localTime(ms: number) {
  return calendar(ms) + " " + clockTime(ms);
}
export function offset(ms: number) {
  const minutes = -new Date(ms).getTimezoneOffset();
  const n = Math.abs(minutes);
  return minutes === 0
    ? "UTC"
    : "UTC" + (minutes > 0 ? "+" : "−") + Math.floor(n / 60) + (n % 60 ? ":" + pad(n % 60) : "");
}

// Each compact wing has 36 DIP. Keep the unit visible even at a rounding boundary.
export function notchNumber(value: bigint, money = false) {
  const local = zh && !money && value < 1_000_000_000_000n;
  const base = local ? 10000n : 1000n;
  const units = local ? ["", "万", "亿"] : ["", "K", "M", "B", "T", "P"];
  let divisor = money ? 100n : 1n;
  for (const unit of units) {
    const decimals = money && !unit && value < 10000n ? 2 : unit && value < divisor * 10n ? 1 : 0;
    const scale = 10n ** BigInt(decimals);
    const rounded = (value * scale + divisor / 2n) / divisor;
    if (rounded < base * scale) {
      const whole = rounded / scale;
      const fraction = String(rounded % scale)
        .padStart(decimals, "0")
        .replace(/0+$/, "");
      return String(whole) + (fraction ? "." + fraction : "") + unit;
    }
    divisor *= base;
  }
  return local ? "1T" : "999P+";
}
export function notchMoney(amount: string) {
  if (amount.startsWith("<")) return "<0.01";
  if (amount.startsWith(">")) return ">−.01";
  const cents = BigInt(amount.replace(/^-?\$/, "").replace(".", ""));
  return (amount.startsWith("-") ? "−" : "") + notchNumber(cents, true);
}
