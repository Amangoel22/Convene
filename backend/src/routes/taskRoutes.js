// Purpose: taskRoutes implements this source module.
import express from "express";
import { prisma } from "../config/prisma.js";
import {
  authenticate,
  authorizeEventMembership,
  authorizeOrgLead,
  authorizeOrganizingTeam,
} from "../middlewares/auth.js";
import { createWorkbookBuffer } from "../utils/workbook.js";

const router = express.Router();
const memberInclude = {
  user: {
    select: { id: true, name: true, email: true, phone: true, avatarUrl: true },
  },
  orgTeam: { select: { id: true, name: true } },
};

const taskInclude = {
  orgTeam: true,
  assignedOrgMember: { include: memberInclude },
  additionalMembers: { include: memberInclude },
};

function assignees(task) {
  return [task.assignedOrgMember, ...task.additionalMembers].filter(Boolean);
}

// Keep the first assignee in the original column for existing tasks and clients.
async function resolveAssignments(body, eventId, user) {
  const ids =
    body.assignedOrgMemberIds ??
    (body.assignedOrgMemberId ? [body.assignedOrgMemberId] : []);
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !id))
    return null;
  const unique = [...new Set(ids)];
  const members = await prisma.orgMember.findMany({
    where: { eventId, id: { in: unique } },
  });
  if (members.length !== unique.length) return null;
  const first = members.find((member) => member.id === unique[0]);
  for (const member of members) {
    await linkMatchingSelf(member, user.id, user.phone);
  }
  return {
    assignedOrgMemberId: first?.id || null,
    orgTeamId: first?.orgTeamId || null,
    additional: unique.slice(1).map((id) => ({ id })),
  };
}

const TASK_WORKBOOK_HEADERS = [
  "Task ID",
  "Task Title",
  "Description",
  "Team",
  "Assigned To",
  "Assigned Phone",
  "Status",
  "Priority",
  "Due Date",
  "Completion State",
  "Created At",
  "Updated At",
];

// Links an explicitly self-assigned pending member to the authenticated account.
async function linkMatchingSelf(member, userId, userPhone) {
  if (
    member?.userId ||
    !userPhone ||
    member.phone?.replace(/\D/g, "") !== userPhone.replace(/\D/g, "")
  )
    return member;
  const existingLink = await prisma.orgMember.findFirst({
    where: { eventId: member.eventId, userId, NOT: { id: member.id } },
    select: { id: true },
  });
  if (existingLink) return member;
  return prisma.orgMember.update({
    where: { id: member.id },
    data: { userId },
  });
}

// Handles router.get.
router.get(
  "/:eventId/tasks",
  authenticate,
  authorizeOrganizingTeam,
  async (req, res) => {
    const { orgTeamId, status, priority } = req.query;
    try {
      const tasks = await prisma.task.findMany({
        where: {
          eventId: req.params.eventId,
          ...(orgTeamId && {
            OR: [{ orgTeamId }, { additionalMembers: { some: { orgTeamId } } }],
          }),
          ...(status && { status }),
          ...(priority && { priority }),
        },
        include: taskInclude,
        orderBy: { createdAt: "desc" },
      });
      return res.json({ tasks });
    } catch (error) {
      return res
        .status(500)
        .json({ error: "Failed to fetch tasks.", details: error.message });
    }
  },
);

// Purpose: export event tasks into a readable workbook for operational reporting.
router.get(
  "/:eventId/tasks/export",
  authenticate,
  authorizeOrganizingTeam,
  async (req, res) => {
    try {
      const event = await prisma.event.findUnique({
        where: { id: req.params.eventId },
        select: { name: true },
      });
      if (!event) return res.status(404).json({ error: "Event not found." });
      const tasks = await prisma.task.findMany({
        where: { eventId: req.params.eventId },
        include: taskInclude,
        orderBy: { createdAt: "asc" },
      });
      const rows = tasks.map((task) => ({
        "Task ID": task.id,
        "Task Title": task.title,
        Description: task.description || "",
        Team: task.orgTeam?.name || "",
        "Assigned To": assignees(task)
          .map((m) => m.name)
          .join(", "),
        "Assigned Phone": assignees(task)
          .map((m) => m.phone || m.user?.phone)
          .filter(Boolean)
          .join(", "),
        Status: task.status === "In_Progress" ? "In Progress" : task.status,
        Priority: task.priority,
        "Due Date": task.dueAt ? task.dueAt.toISOString() : "",
        "Completion State": task.status === "Completed" ? "Completed" : "Open",
        "Created At": task.createdAt.toISOString(),
        "Updated At": task.updatedAt.toISOString(),
      }));
      const buffer = createWorkbookBuffer("Tasks", TASK_WORKBOOK_HEADERS, rows);
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${event.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-tasks.xlsx"`,
      );
      return res.send(buffer);
    } catch (error) {
      return res
        .status(500)
        .json({ error: "Failed to export tasks.", details: error.message });
    }
  },
);

// Handles router.post.
router.post(
  "/:eventId/tasks",
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  async (req, res) => {
    const { title, description, orgTeamId, priority, dueAt } = req.body;
    if (!title?.trim())
      return res.status(400).json({ error: "Task title is required." });
    const validPriorities = ["Critical", "High", "Medium", "Low"];
    if (priority !== undefined && !validPriorities.includes(priority))
      return res.status(400).json({ error: "Invalid task priority." });
    try {
      const assignment = await resolveAssignments(
        req.body,
        req.params.eventId,
        req.user,
      );
      if (!assignment)
        return res
          .status(400)
          .json({ error: "Assigned member does not belong to this event." });
      const { assignedOrgMemberId, additional } = assignment;
      let resolvedOrgTeamId = assignment.orgTeamId;
      if (!assignedOrgMemberId && orgTeamId) {
        const team = await prisma.orgTeam.findFirst({
          where: { id: orgTeamId, eventId: req.params.eventId },
        });
        if (!team)
          return res
            .status(400)
            .json({ error: "Team does not belong to this event." });
        resolvedOrgTeamId = team.id;
      }
      const task = await prisma.task.create({
        data: {
          eventId: req.params.eventId,
          title,
          description,
          orgTeamId: resolvedOrgTeamId,
          assignedOrgMemberId,
          additionalMembers: { connect: additional },
          assignedAt: assignedOrgMemberId ? new Date() : null,
          priority: priority || "Medium",
          dueAt: dueAt ? new Date(dueAt) : null,
          lastUpdatedByName: req.user.name,
        },
        include: taskInclude,
      });
      return res
        .status(201)
        .json({ message: "Task created successfully.", task });
    } catch (error) {
      return res
        .status(500)
        .json({ error: "Failed to create task.", details: error.message });
    }
  },
);

const statusMap = {
  Todo: "Todo",
  "In Progress": "In_Progress",
  In_Progress: "In_Progress",
  Blocked: "Blocked",
  Completed: "Completed",
};

// Handles router.patch.
router.patch("/:taskId/status", authenticate, async (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: "Status is required." });
  if (!statusMap[status])
    return res.status(400).json({ error: "Invalid task status." });
  try {
    const task = await prisma.task.findUnique({
      where: { id: req.params.taskId },
      include: taskInclude,
    });
    if (!task) return res.status(404).json({ error: "Task not found." });
    const membership = await prisma.eventMembership.findUnique({
      where: {
        unique_event_user: { eventId: task.eventId, userId: req.user.id },
      },
    });
    const isAssignedMember = assignees(task).some(
      (member) => member.userId === req.user.id,
    );
    const access = await prisma.orgAccess.findUnique({
      where: {
        unique_event_org_access: { eventId: task.eventId, userId: req.user.id },
      },
    });
    const isOrganizer =
      membership?.role === "organizer" && access?.accessLevel === "lead";
    if (!membership || (!isOrganizer && !(access && isAssignedMember)))
      return res.status(403).json({
        error:
          "Only the assigned member or an organizer can update task status.",
      });
    const prismaStatus = statusMap[status];
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: { status: prismaStatus, lastUpdatedByName: req.user.name },
      include: taskInclude,
    });
    return res.json({ message: "Task status updated.", task: updated });
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Failed to update task status.", details: error.message });
  }
});

// Handles router.patch.
router.patch("/:taskId", authenticate, async (req, res) => {
  const { assignedOrgMemberId, priority, dueAt, description, status } =
    req.body;
  if (description != null && typeof description !== "string")
    return res.status(400).json({ error: "Description must be text." });
  if (status !== undefined && !Object.hasOwn(statusMap, status))
    return res.status(400).json({ error: "Invalid task status." });
  if (
    description === undefined &&
    status === undefined &&
    req.body.assignedOrgMemberIds === undefined &&
    assignedOrgMemberId === undefined &&
    priority === undefined &&
    dueAt === undefined
  )
    return res.status(400).json({
      error: "At least one task assignment field is required.",
    });
  try {
    const task = await prisma.task.findUnique({
      where: { id: req.params.taskId },
      include: taskInclude,
    });
    if (!task) return res.status(404).json({ error: "Task not found." });
    const membership = await prisma.eventMembership.findUnique({
      where: {
        unique_event_user: { eventId: task.eventId, userId: req.user.id },
      },
    });
    if (!membership || membership.role !== "organizer")
      return res.status(403).json({ error: "Organizer access required." });
    const access = await prisma.orgAccess.findUnique({
      where: {
        unique_event_org_access: {
          eventId: task.eventId,
          userId: req.user.id,
        },
      },
    });
    if (!access || access.accessLevel !== "lead")
      return res.status(403).json({
        error: "Lead organizer access is required for this event.",
      });
    const changes = {};
    if (description !== undefined)
      changes.description = description?.trim() || null;
    if (status !== undefined) changes.status = statusMap[status];
    if (
      assignedOrgMemberId !== undefined ||
      req.body.assignedOrgMemberIds !== undefined
    ) {
      const assignment = await resolveAssignments(
        req.body,
        task.eventId,
        req.user,
      );
      if (!assignment)
        return res
          .status(400)
          .json({ error: "Assigned member does not belong to this event." });
      changes.assignedOrgMemberId = assignment.assignedOrgMemberId;
      changes.orgTeamId = assignment.orgTeamId;
      changes.additionalMembers = { set: assignment.additional };
      const previous = new Set(assignees(task).map((member) => member.id));
      const added =
        assignment.assignedOrgMemberId &&
        (!previous.has(assignment.assignedOrgMemberId) ||
          assignment.additional.some(({ id }) => !previous.has(id)));
      if (added) {
        changes.assignedAt = new Date();
      } else if (!assignment.assignedOrgMemberId) {
        changes.assignedAt = null;
      }
    }
    const validPriorities = ["Critical", "High", "Medium", "Low"];
    if (priority !== undefined && !validPriorities.includes(priority))
      return res.status(400).json({ error: "Invalid task priority." });
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: {
        ...changes,
        ...(priority !== undefined ? { priority } : {}),
        ...(dueAt !== undefined
          ? { dueAt: dueAt ? new Date(dueAt) : null }
          : {}),
        lastUpdatedByName: req.user.name,
      },
      include: taskInclude,
    });
    return res.json({ message: "Task assignment updated.", task: updated });
  } catch (error) {
    return res.status(500).json({
      error: "Failed to update task assignment.",
      details: error.message,
    });
  }
});
export default router;
