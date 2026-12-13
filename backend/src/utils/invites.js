import { normalizeEmail, validEmail } from "./email.js";
import { confirmationCode } from "./auth.js";
import { randomBytes } from "node:crypto";

export const createInviteKey = () =>
  Array.from(
    randomBytes(10),
    (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32],
  ).join("");
// Registration and existing-account joins must claim the same event-scoped record.
export class InviteError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function requestInvite(tx, rawKey, user) {
  const inviteKey =
    typeof rawKey === "string" ? rawKey.trim().toUpperCase() : "";
  if (!inviteKey || inviteKey.length > 10)
    throw new InviteError(400, "Invalid event invite key.");
  const member = await tx.orgMember.findUnique({ where: { inviteKey } });
  if (!member) throw new InviteError(400, "Invalid event invite key.");
  if (member.userId)
    throw new InviteError(409, "This event invite key has already been used.");
  await validateApplicant(tx, member, user);
  // Serialize requests with invite rotation and edits to this roster entry.
  const locked = await tx.orgMember.updateMany({
    where: {
      id: member.id,
      inviteKey,
      userId: null,
      phone: member.phone,
      invitedEmail: member.invitedEmail,
    },
    data: { inviteKey },
  });
  if (!locked.count)
    throw new InviteError(
      409,
      "The invitation changed. Ask the organizer for a new key.",
    );
  const now = new Date();
  await tx.eventJoinRequest.deleteMany({
    where: { memberId: member.id, expiresAt: { lte: now } },
  });
  const pending = await tx.eventJoinRequest.findUnique({
    where: { memberId: member.id },
  });
  if (pending && pending.userId !== user.id)
    throw new InviteError(
      409,
      "Invitation pending. Contact your organizer for a replacement.",
    );
  if (!pending)
    await tx.eventJoinRequest.create({
      data: {
        memberId: member.id,
        userId: user.id,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
}

async function validateApplicant(tx, member, user) {
  const phone = user.phone?.replace(/\D/g, "");
  if (
    !phone ||
    !/^\d{10}$/.test(phone) ||
    member.phone?.replace(/\D/g, "") !== phone
  )
    throw new InviteError(
      400,
      "Phone number does not match the invited team member.",
    );

  const invited = normalizeEmail(member.invitedEmail);
  if (!validEmail(invited) || invited !== normalizeEmail(user.email))
    throw new InviteError(
      400,
      "Account email does not match the invitation. Contact your organizer.",
    );
  const { eventId } = member;
  const identity = { eventId, userId: user.id };
  const existing = await tx.eventMembership.findUnique({
    where: { unique_event_user: identity },
  });
  const linked = await tx.orgMember.findUnique({
    where: { unique_event_org_member_user: identity },
  });
  const access = await tx.orgAccess.findUnique({
    where: { unique_event_org_access: identity },
  });
  if (linked || access || existing?.role === "organizer")
    throw new InviteError(
      409,
      "You already belong to this organizing team. Select the event instead.",
    );
}

export async function reviewInvite(tx, eventId, requestId, approve, code) {
  const pending = await tx.eventJoinRequest.findFirst({
    where: {
      id: requestId,
      member: { eventId, userId: null },
      expiresAt: { gt: new Date() },
    },
    include: {
      member: true,
      user: { select: { id: true, phone: true, email: true } },
    },
  });
  if (!pending)
    throw new InviteError(404, "This request expired or was already reviewed.");
  const { member, user } = pending;
  if (approve) {
    if (
      typeof code !== "string" ||
      code.trim().toUpperCase() !== confirmationCode(requestId)
    )
      throw new InviteError(
        400,
        "Check the confirmation code with the invited person.",
      );
    await validateApplicant(tx, member, user);
  }
  const identity = { eventId, userId: user.id };
  // A concurrent claim, key regeneration, phone edit or role change must cancel this transaction.
  const claimed = await tx.orgMember.updateMany({
    where: {
      id: member.id,
      eventId,
      inviteKey: member.inviteKey,
      userId: null,
      phone: member.phone,
      invitedEmail: member.invitedEmail,
      accessLevel: member.accessLevel,
    },
    data: { userId: approve ? user.id : null, inviteKey: createInviteKey() },
  });
  if (claimed.count !== 1)
    throw new InviteError(
      409,
      "Invite changed or already used. Request a new key.",
    );
  const removed = await tx.eventJoinRequest.deleteMany({
    where: { id: requestId, expiresAt: { gt: new Date() } },
  });
  if (!removed.count) throw new InviteError(409, "Request has changed.");
  if (!approve) return;
  const accessLevel = member.accessLevel === "lead" ? "lead" : "member";
  const role = accessLevel === "lead" ? "organizer" : "participant";
  await tx.eventMembership.upsert({
    where: { unique_event_user: identity },
    create: { ...identity, role },
    update: { role },
  });
  await tx.orgAccess.create({ data: { ...identity, accessLevel } });
  await tx.dutyAssignment.updateMany({
    where: { eventId, orgMemberId: member.id },
    data: { userId: user.id },
  });
  return eventId;
}
