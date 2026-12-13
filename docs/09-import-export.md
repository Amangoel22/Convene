# Import and Export

## Participants

The Participants page supports Excel import and export. The backend uses SheetJS (`xlsx`) and accepts one workbook sheet containing participant rows. Team grouping is derived from the shared team code.

The first worksheet must have these five headers, in any order. Each populated record needs all five values. A missing required column or invalid record rejects the entire file before any records are saved.

| Team Code | Team Name | Participant Name | Phone | Email |
| --- | --- | --- | --- | --- |
| EVT01 | Robotics | Priya Singh | 9876543210 | priya@example.test |

Use Phone for the ten-digit phone number. Tel Phone is ignored, even when Phone is missing. Header matching tolerates letter case and spacing. Unrecognized columns are ignored. Other supported columns are optional. New participants default to Member and Unconfirmed.

Team codes group participants within the selected event. Use the same team name for every row with the same code.

For organizing teams, use **Teams → Import crew** with the same required headers. Use new team names. The optional Role column sets team position only. Each person needs an invitation and organizer approval. Participant uploads do not grant organizing access.

Import is organizer-scoped and event-scoped. The server validates the workbook, creates or reuses participant teams, and writes event participants in the selected event.

## Tasks

Tasks can be exported as an event-scoped workbook. Export includes the task fields used by the application, including title, description, assignee, team, status, priority, due date, and completion state.

## Sample files

Generated sample artifacts are stored under:

```text
outputs/2026-10-31-convene/
```

## Safety rules

- Imports always target the active event selected by the authenticated user.
- Do not import secrets, passwords, JWTs, or service credentials.
- Validate team codes before importing large participant workbooks.
- Exported workbooks may contain personal data and should be handled as private event data.
