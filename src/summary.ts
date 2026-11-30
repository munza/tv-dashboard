// The weather panel's sentence: what's coming, in words.
//   Next 2 hours: Buienradar's radar forecast, 5-minute steps for one spot.
//   After that:   Open-Meteo's hourly forecast (weather codes) for the day ahead.
// e.g. "Light rain stopping in 25 minutes. Snow from 20:00 tonight."
//      "Dry until 20:00, then snow tonight."

export type RainStep = { mmh: number; time: string }; // time "HH:MM", Dutch local
export type Hour = { time: string; code: number }; // time "YYYY-MM-DDTHH:00", Dutch local

// raintext lines are "value|HH:MM"; mm/h = 10^((value - 109) / 32).
export function parseRaintext(text: string): RainStep[] {
  return text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split("|"))
    .filter((p) => p.length === 2 && p[1]!.trim())
    .map(([v, time]) => {
      const n = Number(v);
      return { mmh: n > 0 ? 10 ** ((n - 109) / 32) : 0, time: time!.trim() };
    });
}

const WET = 0.1; // mm/h worth mentioning

// What falls, from a WMO weather code (Open-Meteo); undefined when dry.
export function kind(code: number): string | undefined {
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  if ([56, 57, 66, 67].includes(code)) return "freezing rain";
  if ([95, 96, 99].includes(code)) return "thunderstorms";
  if ([51, 53, 55].includes(code)) return "drizzle";
  if ([65, 82].includes(code)) return "heavy rain";
  if (code >= 51) return "rain";
  return undefined;
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function minutesUntil(time: string, now: { h: number; m: number }): number {
  const [h, m] = time.split(":").map(Number) as [number, number];
  let diff = h * 60 + m - (now.h * 60 + now.m);
  if (diff < -720) diff += 1440; // past midnight
  return diff;
}

function when(time: string, now: { h: number; m: number }): string {
  const min = minutesUntil(time, now);
  if (min <= 0) return "now";
  if (min < 60) return `in ${min} minute${min === 1 ? "" : "s"}`;
  return `around ${time}`;
}

function intensity(mmh: number): string {
  return mmh < 1 ? "light " : mmh > 4 ? "heavy " : "";
}

// "this afternoon", "tonight", "tomorrow morning" for an hour of the day ahead.
function partOfDay(hourTime: string, today: string): string {
  const day = hourTime.slice(0, 10);
  const h = Number(hourTime.slice(11, 13));
  if (day === today) return h < 12 ? "this morning" : h < 18 ? "this afternoon" : "tonight";
  if (h < 6) return "overnight";
  return h < 12 ? "tomorrow morning" : h < 18 ? "tomorrow afternoon" : "tomorrow evening";
}

// now: Dutch local time; today: its date "YYYY-MM-DD".
export function summary(steps: RainStep[], hours: Hour[], now: { h: number; m: number }, today: string): string {
  // What the hourly forecast says is falling right now names the radar's rain
  // (radar can't tell snow from rain).
  const nowHour = `${today}T${String(now.h).padStart(2, "0")}:00`;
  const fallingNow = kind(hours.find((h) => h.time === nowHour)?.code ?? 0);
  const what = fallingNow === "snow" || fallingNow === "freezing rain" ? fallingNow : "rain";

  let soon: string | undefined;
  const firstWet = steps.findIndex((s) => s.mmh >= WET);
  if (firstWet === 0) {
    const firstDry = steps.findIndex((s) => s.mmh < WET);
    const peak = Math.max(...steps.slice(0, firstDry === -1 ? undefined : firstDry).map((s) => s.mmh));
    const label = cap(`${what === "rain" ? intensity(peak) : ""}${what}`);
    soon =
      firstDry === -1
        ? `${label} for the next 2 hours.`
        : `${label} stopping ${when(steps[firstDry]!.time, now)}.`;
  } else if (firstWet > 0) {
    const s = steps[firstWet]!;
    soon = `${cap(`${what === "rain" ? intensity(s.mmh) : ""}${what}`)} expected ${when(s.time, now)}.`;
  }

  // The hourly forecast beyond the radar's 2 hours, up to 18 hours ahead.
  const later = hours
    .filter((h) => {
      const ahead = (Date.parse(`${h.time}:00Z`) - Date.parse(`${nowHour}:00Z`)) / 3_600_000;
      return ahead >= 2 && ahead <= 18;
    })
    .find((h) => kind(h.code));
  const laterText = later && `${kind(later.code)} from ${later.time.slice(11, 16)} ${partOfDay(later.time, today)}`;

  if (soon && laterText) return `${soon} ${cap(laterText)}.`;
  if (soon) return soon;
  if (laterText) return `Dry until ${later!.time.slice(11, 16)}, then ${laterText.replace(/ from \d\d:\d\d/, "")}.`;
  if (!steps.length && !hours.length) return "";
  return "Dry for the next 18 hours.";
}
