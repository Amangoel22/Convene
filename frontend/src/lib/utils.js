// Purpose: utils implements this source module.
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { STORAGE_KEYS } from "../constants/storage.js";

// Merges conditional class names and resolves Tailwind conflicts.
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Standardize time strings to uppercase AM/PM and 2-digit hours (e.g., "02:30 PM")
 */
export function formatTimeString(inputStr) {
  if (!inputStr) return "";
  let str = inputStr.trim();

  // If input is 24h format e.g. "14:30" or "9:15"
  const m24 = str.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    let hours = parseInt(m24[1], 10);
    const minutes = m24[2];
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
  }

  // If input includes am/pm e.g. "2:30 pm", "2:30pm", "02:30 pM"
  const mAmPm = str.match(/^(\d{1,2}):(\d{2})\s*([ap]\.?m\.?)$/i);
  if (mAmPm) {
    const hours = String(parseInt(mAmPm[1], 10)).padStart(2, "0");
    const minutes = mAmPm[2];
    const ampm = mAmPm[3].replace(/\./g, "").toUpperCase();
    return `${hours}:${minutes} ${ampm}`;
  }

  return str.toUpperCase();
}

// Formats a Date using the user's saved 12-hour or 24-hour clock preference.
export function formatDisplayTime(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  const use24Hour =
    typeof window !== "undefined" &&
    window.localStorage.getItem(STORAGE_KEYS.timeFormat) === "24h";
  return date.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: !use24Hour,
  });
}

// Formats a persisted time string using the user's saved clock preference.
export function formatDisplayTimeString(inputStr) {
  const parsed = localDateTime(localDateInput(), inputStr);
  if (!parsed) return inputStr || "";
  return formatDisplayTime(parsed);
}

/**
 * Parse 12h/24h time string (e.g., "10:00 AM", "01:00 PM", "14:00") into a Date object for a given base date
 */
export function parseTimeString(timeStr, baseDate = new Date()) {
  if (!timeStr) return null;
  // Normalize dashes and spaces
  const clean = timeStr.replace(/[–—]/g, "-").trim();

  // Match 12h format e.g. "10:00 AM", "01:30 PM", "9:00 AM"
  const match12 = clean.match(/^(\d{1,2}):(\d{2})\s*([AP]\.?M\.?)$/i);
  let hours = 0;
  let minutes = 0;

  if (match12) {
    hours = parseInt(match12[1], 10);
    minutes = parseInt(match12[2], 10);
    if (hours < 1 || hours > 12 || minutes > 59) return null;
    const ampm = match12[3].replace(/\./g, "").toUpperCase();
    if (ampm === "PM" && hours < 12) hours += 12;
    if (ampm === "AM" && hours === 12) hours = 0;
  } else {
    // Match 24h format e.g. "14:00" or "09:30"
    const match24 = clean.match(/^(\d{1,2}):(\d{2})$/);
    if (match24) {
      hours = parseInt(match24[1], 10);
      minutes = parseInt(match24[2], 10);
      if (hours > 23 || minutes > 59) return null;
    } else {
      return null;
    }
  }

  const day = localDateInput(baseDate);
  const clock = [hours, minutes].map((v) => String(v).padStart(2, "0")).join(":");
  return new Date(`${day}T${clock}:00+05:30`);
}

// Returns a valid Date copy or null for an invalid input.
function validDate(value) {
  if (!value) return null;
  const parsed = value instanceof Date ? new Date(value) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// Date-only values are event calendar days, not midnight UTC instants.
export function localDateTime(day, clock) {
  if (!day || !clock) return null;
  const date = validDate(`${String(day).slice(0, 10)}T00:00:00+05:30`);
  return date && parseTimeString(clock, date);
}

export function localDateInput(date = new Date()) {
  return date.toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
}

export function indiaClock(date) {
  return date.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit",
  });
}

// A future timestamp takes precedence over stale seed and template labels.
export function getStageStatus(stage, now = new Date()) {
  const persisted = String(stage?.status || "Upcoming").toLowerCase();

  const start = validDate(stage?.startAt);
  const end = validDate(stage?.endAt);
  if (start && now < start) return "Upcoming";
  if (persisted === "completed") return "Completed";
  if (end && now >= end) return "Completed";
  if (start && now >= start && (!end || now < end)) return "LIVE";

  // Legacy/local stages may only have a timeWindow.
  if (stage?.timeWindow) {
    const [startText, endText] = stage.timeWindow
      .split(/[–—-]/)
      .map((part) => part?.trim());
    const windowStart = parseTimeString(startText, now);
    const windowEnd = parseTimeString(endText, now);
    if (windowEnd && now >= windowEnd) return "Completed";
    if (windowStart && now >= windowStart && (!windowEnd || now < windowEnd))
      return "LIVE";
    return "Upcoming";
  }

  return persisted === "live" ? "LIVE" : "Upcoming";
}

// Determines whether every stage or the event end time has passed.
export function isEventComplete(event, now = new Date()) {
  if (!event) return false;
  const stages = event.stages || [];
  if (stages.length > 0)
    return stages.every((stage) => getStageStatus(stage, now) === "Completed");
  const eventEnd = localDateTime(event.endDate, event.endTime);
  return Boolean(eventEnd && now >= eventEnd);
}

// Derive the dashboard and Run of Show from one chronological timeline.
export function eventTimeline(event, now = new Date()) {
  const stages = (event?.stages || [])
    .map((stage) => ({ ...stage, status: getStageStatus(stage, now) }))
    .sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  const liveStageIndex = stages.findIndex((s) => s.status === "LIVE");
  const liveStage = stages[liveStageIndex];
  const upcomingStage = stages.find((s) => s.status === "Upcoming");
  const completedCount = stages.filter((s) => s.status === "Completed").length;
  const complete = stages.length
    ? completedCount === stages.length
    : isEventComplete(event, now);
  const start = localDateTime(event?.startDate, event?.startTime);
  const target = validDate(upcomingStage?.startAt) || (!stages.length && start);
  const secondsRemaining = target
    ? Math.max(0, Math.ceil((target - now) / 1000))
    : 0;
  const upcoming =
    !liveStage &&
    !complete &&
    completedCount === 0 &&
    (upcomingStage != null || secondsRemaining > 0);
  // Each stage carries equal weight across all dates, including overnight gaps.
  const from = validDate(liveStage?.startAt);
  const until = validDate(liveStage?.endAt);
  const fraction = from && until && until > from
    ? Math.max(0, Math.min(1, (now - from) / (until - from)))
    : 0;
  const progressPercent = complete ? 100 : stages.length
    ? Math.min(99, Math.round(100 * (completedCount + fraction) / stages.length))
    : 0;
  return {
    progressPercent,
    stages,
    liveStage,
    liveStageIndex,
    upcomingStage,
    completedCount,
    complete,
    upcoming,
    secondsRemaining,
  };
}

/**
 * Add hours to a 12h/24h time string and return formatted 12h string (e.g., "10:00 AM" + 1hr -> "11:00 AM")
 */
export function addHoursToTimeString(timeStr, hoursToAdd = 1) {
  const d = parseTimeString(timeStr);
  if (!d) return timeStr;
  const shifted = new Date(d.getTime() + hoursToAdd * 3600000);
  const [hour, minutes] = indiaClock(shifted).split(":");
  let hours = Number(hour);
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
}
