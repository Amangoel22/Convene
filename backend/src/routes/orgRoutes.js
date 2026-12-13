import { importCrew } from "./crewImport.js";
import { normalizeEmail, validEmail } from "../utils/email.js";
// Purpose: orgRoutes implements this source module.
import express from "express";
import {
  createInviteKey,
  reviewInvite,
  InviteError,
} from "../utils/invites.js";
import { limitAuth } from "../middlewares/security.js";
import { prisma } from "../config/prisma.js";
import {
  authenticate,
  authorizeEventMembership,
  authorizeOrgLead,
  authorizeOrganizingTeam,
} from "../middlewares/auth.js";

const router = express.Router();
router.post(
  "/:eventId/organizing-teams/import",
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  ...importCrew,
);
function publicMember(member) {
  if (member.userId) delete member.inviteKey;
  return member;
}
const positions = ["leader", "co-leader", "member"];

const memberInclude = {
  user: {
    select: { id: true, name: true, email: true, phone: true, avatarUrl: true },
  },
};
router.post(
  "/:eventId/join-requests/:requestId",
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  limitAuth,
  async (req, res, next) => {
    const { decision, code } = req.body || {};
    if (!["approve", "reject"].includes(decision))
      return res.status(400).json({ error: "Choose approve or reject." });
    try {
      await prisma.$transaction((tx) =>
        reviewInvite(
          tx,
          req.eventId,
          req.params.requestId,
          decision === "approve",
          code,
        ),
      );
      return res.json({ decision });
    } catch (error) {
      if (error instanceof InviteError)
        return res.status(error.status).json({ error: error.message });
      if (error.code === "P2002")
        return res.status(409).json({ error: "Already linked to this event." });
      next(error);
    }
  },
);

// Handles normalizeAccessLevel.
function normalizeAccessLevel(value, fallback = "member") {
  return value === "lead" || value === "member" ? value : fallback;
}

// A creator may have event access before joining any crew team.
router.put(
  "/:eventId/organizing-teams/self",
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  async (req, res) => {
    const { eventId } = req.params;
    const { id: userId, name, phone } = req.user;
    try {
      const member = await prisma.$transaction(async (tx) => {
        const where = { unique_event_org_member_user: { eventId, userId } };
        const existing = await tx.orgMember.findUnique({
          where,
          include: { ...memberInclude, orgTeam: true },
        });
        if (existing) return existing;
        const teamName = "Organizers";
        const team = await tx.orgTeam.upsert({
          where: { unique_event_org_team_name: { eventId, name: teamName } },
          create: { eventId, name: teamName },
          update: { name: teamName },
        });
        return tx.orgMember.upsert({
          where,
          create: {
            eventId,
            userId,
            name,
            phone,
            orgTeamId: team.id,
            inviteKey: createInviteKey(),
            role: "leader",
            accessLevel: "lead",
          },
          update: {},
          include: { ...memberInclude, orgTeam: true },
        });
      });
      return res.json({ member: publicMember(member) });
    } catch {
      return res
        .status(500)
        .json({ error: "Could not load your organizer profile." });
    }
  },
);

// Handles router.get.
router.get(
  "/:eventId/organizing-teams",
  authenticate,
  authorizeOrganizingTeam,
  async (req, res) => {
    try {
      const teams = await prisma.orgTeam.findMany({
        where: { eventId: req.params.eventId },
        include: {
          members: { include: memberInclude, orderBy: { createdAt: "asc" } },
        },
        orderBy: { name: "asc" },
      });
      const access = await prisma.orgAccess.findUnique({
        where: {
          unique_event_org_access: {
            eventId: req.eventId,
            userId: req.user.id,
          },
        },
      });
      for (const team of teams)
        for (const member of team.members)
          if (
            member.userId ||
            access?.accessLevel !== "lead" ||
            req.eventMembership.role !== "organizer"
          )
            delete member.inviteKey;
      const requests =
        access?.accessLevel === "lead" &&
        req.eventMembership.role === "organizer"
          ? await prisma.eventJoinRequest.findMany({
              where: {
                member: { eventId: req.eventId, userId: null },
                expiresAt: { gt: new Date() },
              },
              select: {
                id: true,
                expiresAt: true,
                user: { select: { name: true, email: true } },
                member: {
                  select: {
                    id: true,
                    name: true,
                    phone: true,
                    accessLevel: true,
                    orgTeam: { select: { name: true } },
                  },
                },
              },
            })
          : [];
      return res.json({ teams, requests });
    } catch (error) {
      return res.status(500).json({
        error: "Failed to fetch organizing teams.",
        details: error.message,
      });
    }
  },
);

// Handles router.post.
router.post(
  "/:eventId/organizing-teams",
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  async (req, res) => {
    const { name, description, members = [] } = req.body;
    if (!name?.trim())
      return res.status(400).json({ error: "Team name is required." });
    if (
      members.some(
        (member) => member.name?.trim() && !/^\d{10}$/.test(member.phone || ""),
      )
    )
      return res.status(400).json({
        error: "Every added member must have a 10-digit phone number.",
      });
    if (
      members.some(
        (m) =>
          m.name?.trim() && !m.userId && !validEmail(normalizeEmail(m.email)),
      )
    )
      return res
        .status(400)
        .json({ error: "Every invited member needs a valid email." });
    if (
      members.some((m) => m.role && !positions.includes(m.role)) ||
      members.filter((m) => m.role === "leader").length > 1
    )
      return res
        .status(400)
        .json({ error: "Choose valid team positions and at most one lead." });
    try {
      const team = await prisma.orgTeam.create({
        data: {
          eventId: req.params.eventId,
          name: name.trim(),
          description: description?.trim() || null,
          members: {
            create: members
              .filter((member) => member.name?.trim())
              .map((member) => {
                return {
                  eventId: req.params.eventId,
                  userId: member.userId || null,
                  invitedEmail: normalizeEmail(member.email) || null,
                  inviteKey: createInviteKey(),
                  name: member.name.trim(),
                  phone: member.phone?.trim() || null,
                  role: member.role || "member",
                  accessLevel: normalizeAccessLevel(member.accessLevel),
                };
              }),
          },
        },
        include: { members: { include: memberInclude } },
      });
      await Promise.all(
        team.members
          .filter((member) => member.userId)
          .map((member) => {
            const accessLevel = normalizeAccessLevel(member.accessLevel);
            return Promise.all([
              prisma.orgAccess.upsert({
                where: {
                  unique_event_org_access: {
                    eventId: req.params.eventId,
                    userId: member.userId,
                  },
                },
                update: { accessLevel },
                create: {
                  eventId: req.params.eventId,
                  userId: member.userId,
                  accessLevel,
                },
              }),
              prisma.eventMembership.upsert({
                where: {
                  unique_event_user: {
                    eventId: req.params.eventId,
                    userId: member.userId,
                  },
                },
                update: {
                  role: accessLevel === "lead" ? "organizer" : "participant",
                },
                create: {
                  eventId: req.params.eventId,
                  userId: member.userId,
                  role: accessLevel === "lead" ? "organizer" : "participant",
                },
              }),
            ]);
          }),
      );
      team.members.forEach(publicMember);
      return res
        .status(201)
        .json({ message: "Organizing team created successfully.", team });
    } catch (error) {
      if (error.code === "P2002")
        return res.status(409).json({
          error: "A team with this name already exists for the event.",
        });
      return res.status(500).json({
        error: "Failed to create organizing team.",
        details: error.message,
      });
    }
  },
);

// Handles router.post.
router.post(
  "/:eventId/organizing-teams/:teamId/members",
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  async (req, res) => {
    const { name, phone, userId, role, accessLevel } = req.body;
    if (!name?.trim())
      return res.status(400).json({ error: "Member name is required." });
    if (!/^\d{10}$/.test(phone || ""))
      return res
        .status(400)
        .json({ error: "Phone number must contain exactly 10 digits." });
    try {
      const team = await prisma.orgTeam.findFirst({
        where: { id: req.params.teamId, eventId: req.params.eventId },
      });
      if (!team)
        return res.status(404).json({ error: "Organizing team not found." });
      const invitedEmail = normalizeEmail(req.body.email);
      if (!userId && !validEmail(invitedEmail))
        return res
          .status(400)
          .json({ error: "A valid invited email is required." });
      if (role && !positions.includes(role))
        return res.status(400).json({ error: "Invalid team position." });
      if (
        role === "leader" &&
        (await prisma.orgMember.findFirst({
          where: { orgTeamId: team.id, role: "leader" },
        }))
      )
        return res.status(409).json({ error: "This team already has a lead." });
      const linkedUserId = userId || null;
      const normalizedAccessLevel =
        linkedUserId === req.user.id
          ? "lead"
          : normalizeAccessLevel(accessLevel);
      const member = await prisma.orgMember.create({
        data: {
          eventId: req.params.eventId,
          orgTeamId: team.id,
          userId: linkedUserId,
          invitedEmail: invitedEmail || null,
          inviteKey: createInviteKey(),
          name: name.trim(),
          phone: phone?.trim() || null,
          role: role || "member",
          accessLevel: normalizedAccessLevel,
        },
      });
      if (linkedUserId) {
        await prisma.orgAccess.upsert({
          where: {
            unique_event_org_access: {
              eventId: req.params.eventId,
              userId: linkedUserId,
            },
          },
          update: { accessLevel: normalizedAccessLevel },
          create: {
            eventId: req.params.eventId,
            userId: linkedUserId,
            accessLevel: normalizedAccessLevel,
          },
        });
        await prisma.eventMembership.upsert({
          where: {
            unique_event_user: {
              eventId: req.params.eventId,
              userId: linkedUserId,
            },
          },
          update: {
            role:
              normalizedAccessLevel === "lead" ? "organizer" : "participant",
          },
          create: {
            eventId: req.params.eventId,
            userId: linkedUserId,
            role:
              normalizedAccessLevel === "lead" ? "organizer" : "participant",
          },
        });
      }
      return res
        .status(201)
        .json({
          message: "Team member added successfully.",
          member: publicMember(member),
        });
    } catch (error) {
      return res
        .status(500)
        .json({ error: "Failed to add team member.", details: error.message });
    }
  },
);

// Handles router.patch.
router.patch(
  "/:eventId/organizing-teams/:teamId/members/:memberId/key",
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  async (req, res) => {
    try {
      const member = await prisma.orgMember.findFirst({
        where: {
          id: req.params.memberId,
          orgTeamId: req.params.teamId,
          eventId: req.params.eventId,
        },
      });
      if (!member)
        return res.status(404).json({ error: "Team member not found." });
      if (member.userId)
        return res.status(409).json({ error: "This member already joined." });
      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.orgMember.update({
          where: { id: member.id, userId: null },
          data: { inviteKey: createInviteKey() },
        });
        await tx.eventJoinRequest.deleteMany({
          where: { memberId: member.id },
        });
        return row;
      });
      return res.json({
        message: "Invite key regenerated.",
        inviteKey: updated.inviteKey,
      });
    } catch (error) {
      return res.status(500).json({
        error: "Failed to regenerate invite key.",
        details: error.message,
      });
    }
  },
);

// Handles router.patch.
// Handles router.patch.
router.patch(
  "/:eventId/organizing-teams/:teamId/members/:memberId",
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  async (req, res) => {
    const { name, phone, userId, role, orgTeamId, accessLevel } = req.body;
    if (!name?.trim())
      return res.status(400).json({ error: "Member name is required." });
    if (!/^\d{10}$/.test(phone || ""))
      return res
        .status(400)
        .json({ error: "Phone number must contain exactly 10 digits." });
    try {
      if (
        orgTeamId &&
        !(await prisma.orgTeam.findFirst({
          where: { id: orgTeamId, eventId: req.params.eventId },
        }))
      )
        return res
          .status(400)
          .json({ error: "Target team does not belong to this event." });
      const existingMember = await prisma.orgMember.findFirst({
        where: {
          id: req.params.memberId,
          orgTeamId: req.params.teamId,
          eventId: req.params.eventId,
        },
      });
      if (!existingMember)
        return res.status(404).json({ error: "Team member not found." });
      if (userId !== undefined && userId !== existingMember.userId)
        return res.status(409).json({
          error: "Use a separate invitation for a different account.",
        });
      const linkedUserId = existingMember.userId;
      const invitedEmail = linkedUserId
        ? existingMember.invitedEmail
        : normalizeEmail(req.body.email ?? existingMember.invitedEmail);
      if (!linkedUserId && !validEmail(invitedEmail))
        return res
          .status(400)
          .json({ error: "Add a valid invited email before saving." });
      if (role && !positions.includes(role))
        return res.status(400).json({ error: "Invalid team position." });
      if (
        role === "leader" &&
        (await prisma.orgMember.findFirst({
          where: {
            orgTeamId: orgTeamId || existingMember.orgTeamId,
            role: "leader",
            NOT: { id: existingMember.id },
          },
        }))
      )
        return res
          .status(409)
          .json({
            error: "This team already has a lead. Change their position first.",
          });
      const normalizedAccessLevel =
        accessLevel === undefined
          ? existingMember.accessLevel
          : linkedUserId === req.user.id
            ? "lead"
            : normalizeAccessLevel(accessLevel, existingMember.accessLevel);
      const rotate =
        !linkedUserId &&
        (invitedEmail !== existingMember.invitedEmail ||
          phone !== existingMember.phone ||
          normalizedAccessLevel !== existingMember.accessLevel ||
          (orgTeamId && orgTeamId !== existingMember.orgTeamId));
      const member = await prisma.$transaction(async (tx) => {
        const row = await tx.orgMember.update({
          where: {
            id: existingMember.id,
            userId: existingMember.userId,
            inviteKey: existingMember.inviteKey,
          },
          data: {
            name: name.trim(),
            phone: phone?.trim() || null,
            userId: linkedUserId,
            invitedEmail,
            role: role || existingMember.role,
            accessLevel: normalizedAccessLevel,
            ...(orgTeamId ? { orgTeamId } : {}),
            ...(rotate ? { inviteKey: createInviteKey() } : {}),
          },
          include: { user: { select: memberInclude.user.select } },
        });
        if (rotate)
          await tx.eventJoinRequest.deleteMany({ where: { memberId: row.id } });
        if (
          linkedUserId &&
          accessLevel !== undefined &&
          normalizedAccessLevel !== existingMember.accessLevel
        ) {
          await tx.orgAccess.upsert({
            where: {
              unique_event_org_access: {
                eventId: req.params.eventId,
                userId: linkedUserId,
              },
            },
            update: { accessLevel: normalizedAccessLevel },
            create: {
              eventId: req.params.eventId,
              userId: linkedUserId,
              accessLevel: normalizedAccessLevel,
            },
          });
          await tx.eventMembership.upsert({
            where: {
              unique_event_user: {
                eventId: req.params.eventId,
                userId: linkedUserId,
              },
            },
            update: {
              role:
                normalizedAccessLevel === "lead" ? "organizer" : "participant",
            },
            create: {
              eventId: req.params.eventId,
              userId: linkedUserId,
              role:
                normalizedAccessLevel === "lead" ? "organizer" : "participant",
            },
          });
        }
        return row;
      });
      return res.json({
        message: "Team member updated successfully.",
        member: publicMember(member),
      });
    } catch (error) {
      return res.status(500).json({
        error: "Failed to update team member.",
        details: error.message,
      });
    }
  },
);

// Handles router.delete.
router.delete(
  "/:eventId/organizing-teams/:teamId/members/:memberId",
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  async (req, res) => {
    try {
      const { eventId, teamId, memberId } = req.params;
      const outcome = await prisma.$transaction(async (tx) => {
        const where = { id: memberId, orgTeamId: teamId, eventId };
        const member = await tx.orgMember.findFirst({ where });
        if (!member) return "missing";
        if (member.userId === req.user.id) return "self";

        const removed = await tx.orgMember.deleteMany({
          where: { ...where, userId: member.userId },
        });
        if (!removed.count) return "missing";
        if (!member.userId) return "removed";

        const userId = member.userId;
        const participant = await tx.eventParticipant.findUnique({
          where: { unique_event_participant: { eventId, userId } },
          select: { id: true },
        });
        await tx.orgAccess.deleteMany({ where: { eventId, userId } });
        if (participant) {
          await tx.eventMembership.updateMany({
            where: { eventId, userId },
            data: { role: "participant" },
          });
        } else {
          await tx.eventMembership.deleteMany({ where: { eventId, userId } });
        }
        return "removed";
      });
      if (outcome === "missing")
        return res.status(404).json({ error: "Team member not found." });
      if (outcome === "self")
        return res.status(409).json({
          error: "You cannot remove yourself from the organizing team.",
        });
      return res.json({ message: "Team member removed successfully." });
    } catch (error) {
      return res.status(500).json({
        error: "Failed to remove team member.",
        details: error.message,
      });
    }
  },
);

export default router;
