# API Contract

Base URL: `/api`

Production uses an HttpOnly session cookie. Browser requests include credentials and send `X-Convene-Request: 1` on writes. The development and test environments also accept a bearer token when no cookie is present.

## Authentication

- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `POST /auth/logout` revokes the current session. Send `{"everywhere": true}` for all sessions.
- `PATCH /auth/password` invalidates previous logins and issues a new session to the current browser.

A protected request returning HTTP 401 with `code` equal to `SESSION_ENDED` requires a new sign-in. An incorrect current password also returns 401 but leaves the session active. Use the response's `X-Request-Id` to look up the reason in application logs.

## Events

- `GET /events` returns memberships with `isOrganizingTeam` for workspace selection.
- `POST /events` creates the event, lead membership, stages and venues together. Each stage accepts a title, ISO `startAt` and `endAt`, and an optional `location`. Stages start with the stored status `Upcoming`.
- `GET /events/:eventId` returns event data after membership authorization. Only organizing teams receive `participants` and `participantTeams`.

## Stages

- `GET /events/:eventId/stages`: event stages with venue/images.
- `POST /events/:eventId/stages`: lead organizer creates a stage.
- `PATCH /stages/:stageId`: lead organizer updates a stage.

Send ISO timestamps with an offset for `startAt` and `endAt`. The end must follow the start. Legacy `timeWindow` input uses the event date and Indian Standard Time. Use a venue and organizing team from the same event. A `location` name creates or reuses an event venue. The dashboard and Run of Show derive current progress from stage times and honor manual completion only after the stage starts.

## Tasks

- `GET /events/:eventId/tasks`
- `GET /events/:eventId/tasks/export`
- `POST /events/:eventId/tasks`: lead organizer creates a task.
- `PATCH /tasks/:taskId/status` permits the event's organizers and the task's linked assignee with event membership and organization access.

Task lists and exports require [organizing team access](04-permissions.md), as do duty lists and the organizing team directory. Task creation and editing accept `assignedOrgMemberIds`. The first member uses the legacy `assignedOrgMemberId` field. Additional members are returned in `additionalMembers`. An empty list clears the assignment. Organizers can obtain their own event profile via `PUT /events/:eventId/organizing-teams/self`.

## Participants and QR

- `POST /participants/:eventId/register` requires an organizer of the target event.
- `POST /participants/:eventId/participants/import` requires lead organizer access. It updates event registrations and teams while preserving existing shared account names and phone numbers.
- `GET /participants/:eventId/participants/export` requires organizing team access.
- `GET /participants/:eventId/participants` requires organizing team access.
- `PATCH /participants/:eventId/participants/:id/status` updates `checkInStatus`, `internalNotes`, or both. Use the event registration ID.
- `PATCH /participants/:eventId/teams/:teamId/status` updates team status.
- `PATCH /participants/:eventId/teams/:teamId/notes` updates team notes.
- `POST /qr/verify`: organizer of the QR participant's event only.

Participant and team edits require Organizer access for the record's event. A mismatched event and record return 404. Legacy PATCH paths without `:eventId` still require an exact registration or team ID. A shared user ID cannot select a registration.

## Duties, inventory, resources, and issues

- `GET|POST /events/:eventId/duties`
- `PATCH /events/:eventId/duties/:dutyId`
- `GET|POST /events/:eventId/inventory`
- `PATCH /events/:eventId/inventory/:itemId`
- `GET|POST|PATCH /events/:eventId/resources`
- `GET|POST /events/:eventId/issues`
- `PATCH /events/:eventId/issues/:issueId/status` accepts `status` values `In_Progress`, `Resolved` (shown as Fixed) or `Closed` (incorrect report). Both final states require nonblank `feedback`.
- `PATCH /events/:eventId/issues/:issueId/close` remains a legacy alias for recording a fix with `feedback`. Use the status endpoint for incorrect reports.

Resource writes require organizer access. Event members may report issues. New reports start Open. Only organizers can change issue status. Final outcomes cannot be overwritten. The reporter is taken from the authenticated user.

## Error conventions

- `400`: invalid or missing input
- `401`: missing/invalid JWT
- `403`: authenticated but not authorized for the event/action
- `404`: record not found
- `409`: duplicate event-scoped record
- `500`: unexpected server failure
