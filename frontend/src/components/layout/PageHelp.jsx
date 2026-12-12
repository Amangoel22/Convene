import { useRef } from "react";
import { CircleHelp, X } from "lucide-react";

const schedule = {
  Upcoming: "The scheduled start time is still ahead.",
  Live: "The stage is underway. Its venue takes precedence over the event location.",
  Completed:
    "The end time has passed or an organizer finished the stage after it started.",
  Progress:
    "All days share one percentage. Each stage counts equally. The live stage earns partial credit as time passes. Breaks hold the last percentage.",
};
const guide = {
  Dashboard: {
    "My pending tasks":
      "Your Todo and In Progress tasks, including tasks shared with others.",
    "My upcoming shifts": "Duties assigned to you that have yet to start.",
    "Unresolved issues": "Open and In Progress reports across this event.",
    "Between stages":
      "Nothing is live right now. The countdown points to the next stage.",
    ...schedule,
  },
  "Run of Show": {
    ...schedule,
    "Stage time": "Start and end times follow Indian Standard Time (IST).",
  },
  Issues: {
    Open: "Every new report starts here. Nobody has marked it in progress yet.",
    "In Progress": "An organizer has marked the issue as being worked on.",
    Close:
      "Use for a duplicate or incorrect report. Explain why it was flagged by mistake. It stays in history as Closed.",
    "Mark fixed":
      "The problem was real and has been resolved. Record what fixed it.",
    Priority:
      "Critical means immediate intervention. High means urgent, Medium means routine attention and Low means minor disruption.",
  },
  Participants: {
    "Teams and people":
      "The summary cards and status filter count teams. Each row shows one person’s own status, which may differ from their team’s.",
    Unconfirmed: "Registered, awaiting confirmation.",
    Confirmed: "Participation is confirmed. Arrival is recorded separately.",
    "Checked In": "Arrival has been recorded for this event.",
    Absent: "Expected but recorded as missing.",
    Withdrawn: "The participant opted out.",
    Rejected: "The registration was declined.",
  },
  Tasks: {
    Todo: "Work has yet to start. Assigning someone leaves the status unchanged.",
    "In Progress": "Work has started.",
    Completed:
      "The work is done. Clearing the completion checkbox returns it to In Progress.",
    Pending: "Includes both Todo and In Progress.",
    Overdue: "An unfinished task whose due date has passed.",
    Assignees:
      "Everyone named shares the same task and status. Assign to me adds you to the list.",
  },
  Duties: {
    Duty: "A scheduled shift with a start time, end time and location.",
    "Assigned personnel":
      "People sharing the shift. Assign to me adds you alongside any selected teammates.",
    Upcoming: "The shift starts in the future.",
  },
  Teams: {
    Organizer: "Can manage this event, its people and access levels.",
    Member:
      "Can view most event information, report issues and update assigned work.",
    Joined: "The organizing member is linked to a user account.",
    Team: "A group of organizers and members working together in this event.",
  },
  Inventory: {
    Required: "How many units the event needs.",
    Available: "How many units are on hand for use.",
    Defective: "Units recorded as faulty or damaged.",
  },
  Resources: {
    "Resource Vault": "Files shared with the team for the selected event.",
    Category: "The label used to group resources by type.",
  },
  Settings: {
    Appearance:
      "Choose a color theme on this device. The palette in the navigation bar changes the same preference.",
    "Notification alerts": "Your preference for workspace alerts.",
    "Time display":
      "How times are shown. The event schedule follows Indian Standard Time.",
    Password: "Changes your sign-in password across events.",
  },
};

export function PageHelp({ page }) {
  const dialog = useRef(null);
  if (!guide[page]) return null;
  return (
    <>
      <button
        type="button"
        title={page + " help"}
        aria-label={page + " help"}
        aria-haspopup="dialog"
        onClick={() => dialog.current.showModal()}
        className="grid place-items-center rounded-full field-token text-token-secondary h-9 w-9 hover:text-token-accent"
      >
        <CircleHelp size={18} />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="page-help-title"
        className="m-auto max-h-[80dvh] overflow-y-auto w-[92vw] max-w-lg rounded-3xl surface-card-token text-token-primary p-6 shadow-token-card backdrop:bg-black/30"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="type-lg weight-bold" id="page-help-title">
            {page} guide
          </h2>
          <button
            type="button"
            aria-label="Close help"
            className="rounded-full field-token h-8 w-8 grid place-items-center"
            onClick={() => dialog.current.close()}
          >
            <X size={16} />
          </button>
        </div>
        <dl className="space-y-3">
          {Object.entries(guide[page]).map(([name, text]) => (
            <div key={name}>
              <dt className="type-sm weight-bold">{name}</dt>
              <dd className="type-xs text-token-secondary mt-1">{text}</dd>
            </div>
          ))}
        </dl>
      </dialog>
    </>
  );
}
