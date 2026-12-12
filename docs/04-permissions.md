# Permissions

The web workspace is for organizing teams. A user can organize one event and attend another. Only events they organize appear in the workspace.

## Access within one event

| Action | Organizer | Member | Attendee only |
| --- | --- | --- | --- |
| View roster, crew, tasks and duties | Yes | Yes | No |
| Export participant and task workbooks | Yes | Yes | No |
| Register or import participants, edit check-ins and notes, verify QR | Yes | No | No |
| Manage teams, stages, assignments, inventory and resources | Yes | No | No |
| Change task status | Any task | Assigned tasks only | No |
| Report an issue | Yes | Yes | Yes |
| Change issue status | Yes | No | No |

Organizer access requires organizer membership and `OrgAccess.accessLevel = lead` for the same event. Older organizer memberships with member access have the Member permissions. Invited crew accounts stored with participant membership get staff reads through a linked crew profile and organization access in that event. The Tasks page shows Members their own assignments.

Removing a crew profile revokes organization access and event membership for that event in one transaction. If the same person also has a participant registration, the transaction preserves that registration and retains participant membership. Organizers cannot remove their own crew profile.

Team titles and task or duty assignments are separate from access levels. Attendance endpoints for event details, stages, inventory, resources and issues still use event membership.

## Isolation requirements

- Resolve the target record first, then derive its `eventId`.
- Check membership for that exact event.
- Never trust an event ID supplied only in a body when the target record already has an event.
- QR verification must check organizer membership for the participant's event.
- Use the event registration ID for participant edits. An account ID may belong to many registrations.
- Registration and import must preserve existing shared account details.
- Issue reporting derives the reporter from the authenticated JWT.
