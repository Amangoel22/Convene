import assert from "node:assert/strict";
import test from "node:test";
import {
  eventTimeline,
  indiaClock,
  localDateInput,
  getStageStatus,
  localDateTime,
  isEventComplete,
} from "../src/lib/utils.js";

const doors = {
  title: "Doors Open",
  startAt: "2030-01-18T09:00:00Z",
  endAt: "2030-01-18T10:00:00Z",
  status: "Completed",
};
const opening = {
  title: "Opening Session",
  startAt: "2030-01-18T10:15:00Z",
  endAt: "2030-01-18T11:00:00Z",
  status: "LIVE",
};
const event = { stages: [opening, doors] };

test("future demo labels cannot create progress or a live stage", () => {
  const now = new Date("2030-01-17T09:00:00Z");
  const view = eventTimeline(event, now);
  assert.equal(view.liveStage, undefined);
  assert.equal(view.upcomingStage.title, "Doors Open");
  assert.equal(view.secondsRemaining, 86400);
  assert.equal(view.completedCount, 0);
  assert.equal(view.upcoming, true);
  assert.equal(isEventComplete({ stages: [doors] }, now), false);
});

test("manual completion applies after start, and gaps have no live stage", () => {
  assert.equal(
    getStageStatus(doors, new Date("2030-01-18T09:15:00Z")),
    "Completed",
  );
  const gap = eventTimeline(event, new Date("2030-01-18T10:10:00Z"));
  assert.equal(gap.upcoming, false);
  assert.equal(gap.liveStage, undefined);
  assert.equal(gap.secondsRemaining, 300);
  const live = eventTimeline(event, new Date(opening.startAt));
  assert.equal(live.liveStage.title, "Opening Session");
  assert.equal(live.upcomingStage, undefined);
  assert.equal(eventTimeline(event, new Date(opening.endAt)).complete, true);
});

test("calendar day and AM/PM survive the local clock conversion", () => {
  const day = "2030-01-18T00:00:00.000Z";
  const start = localDateTime(day, "12:15 AM");
  assert.equal(localDateInput(start), "2030-01-18");
  assert.equal(start.toISOString(), "2030-01-17T18:45:00.000Z");
  assert.equal(indiaClock(localDateTime(day, "12:15 PM")), "12:15");
  assert.equal(indiaClock(new Date("2026-12-19T09:00:00Z")), "14:30");
  assert.equal(localDateTime(day, "22:70"), null);
  const view = eventTimeline(
    { startDate: day, startTime: "01:15 AM", stages: [] },
    start,
  );
  assert.equal(view.secondsRemaining, 3600);
  assert.equal(view.upcoming, true);
});

test("two-day progress holds overnight and includes the live stage fraction", () => {
  const stages = Array.from({ length: 10 }, (_, i) => {
    const hour = i < 3 ? 9 + i : 9 + i - 3;
    const at = h => `2030-01-${i < 3 ? 18 : 19}T${String(h).padStart(2,"0")}:00:00+05:30`;
    return { startAt: at(hour), endAt: at(hour+1) };
  });
  const progress = time => eventTimeline({ stages }, new Date("2030-01-"+time+":00+05:30")).progressPercent;
  assert.equal(progress("18T12:00"), 30);
  assert.equal(progress("19T00:00"), 30);
  assert.equal(progress("19T09:00"), 30);
  assert.equal(progress("19T11:30"), 55);
  assert.equal(progress("19T16:00"), 100);
});
