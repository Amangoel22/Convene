// New clients supply absolute timestamps. A legacy clock is relative to the
// event's calendar date, without converting midnight to another date first.
function atClock(date, clock) {
  const match = String(clock || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes >= 60 || hours > 23) return null;
  if (match[3]) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (match[3].toLowerCase() === "pm" ? 12 : 0);
  }
  const day = new Date(date).toISOString().slice(0, 10);
  const result = new Date(`${day}T00:00:00+05:30`);
  result.setUTCMinutes(result.getUTCMinutes() + hours * 60 + minutes);
  return result;
}

export function stageTimes(stage, eventDate) {
  const [start, end] = String(stage.timeWindow || "").split(/[–—-]/);
  const startAt = stage.startAt
    ? new Date(stage.startAt)
    : atClock(eventDate, stage.startTime || start);
  const endAt = stage.endAt
    ? new Date(stage.endAt)
    : atClock(eventDate, stage.endTime || end);
  if (!startAt || !endAt || !(endAt > startAt)) {
    const error = new Error(
      "Each stage needs a valid start and a later end time.",
    );
    error.statusCode = 400;
    throw error;
  }
  return { startAt, endAt };
}
