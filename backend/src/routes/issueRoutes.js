// Purpose: issueRoutes lets event members report and close operational issues.
import express from "express";
import { prisma } from "../config/prisma.js";
import {
  authenticate,
  authorizeEventMembership,
  authorizeOrgLead,
} from "../middlewares/auth.js";

const router = express.Router();
const issueInclude = {
  reporterUser: { select: { id: true, name: true, email: true } },
};
const priorities = ["Critical", "High", "Medium", "Low"];

// Lists issues for every authenticated event member.
router.get(
  "/:eventId/issues",
  authenticate,
  authorizeEventMembership(),
  async (req, res) => {
    try {
      const issues = await prisma.issue.findMany({
        where: { eventId: req.params.eventId },
        include: issueInclude,
        orderBy: { createdAt: "desc" },
      });
      return res.json({ issues });
    } catch (error) {
      return res
        .status(500)
        .json({ error: "Failed to fetch issues.", details: error.message });
    }
  },
);

// Reports an issue using the authenticated user as its reporter.
router.post(
  "/:eventId/issues",
  authenticate,
  authorizeEventMembership(),
  async (req, res) => {
    const { title, priority, description } = req.body;
    if (!title?.trim())
      return res.status(400).json({ error: "Issue title is required." });
    if (!priorities.includes(priority))
      return res
        .status(400)
        .json({ error: "A valid issue priority is required." });
    try {
      // Guard against accidental rapid double-submission (within last 4 seconds)
      const recentDuplicate = await prisma.issue.findFirst({
        where: {
          eventId: req.params.eventId,
          title: title.trim(),
          reporterUserId: req.user.id,
          createdAt: {
            gte: new Date(Date.now() - 4000),
          },
        },
        include: issueInclude,
      });
      if (recentDuplicate) {
        return res.status(200).json({ issue: recentDuplicate });
      }

      const issue = await prisma.issue.create({
        data: {
          eventId: req.params.eventId,
          title: title.trim(),
          priority,
          status: "Open",
          description: description?.trim() || null,
          reporterUserId: req.user.id,
        },
        include: issueInclude,
      });
      return res.status(201).json({ issue });
    } catch (error) {
      return res
        .status(500)
        .json({ error: "Failed to report issue.", details: error.message });
    }
  },
);

// Legacy /close requests record a fix. New clients send an explicit outcome.
router.patch(
  ["/:eventId/issues/:issueId/status", "/:eventId/issues/:issueId/close"],
  authenticate,
  authorizeEventMembership(["organizer"]),
  authorizeOrgLead(),
  async (req, res) => {
    const status = req.path.endsWith("/close") ? "Resolved" : req.body?.status;
    if (!["In_Progress", "Resolved", "Closed"].includes(status))
      return res.status(400).json({ error: "Invalid issue status." });
    const starting = status === "In_Progress";
    const feedback =
      typeof req.body?.feedback === "string" ? req.body.feedback.trim() : "";
    if (!starting && !feedback)
      return res
        .status(400)
        .json({
          error:
            status === "Closed"
              ? "A reason for closing is required."
              : "Resolution feedback is required.",
        });
    const where = { id: req.params.issueId, eventId: req.params.eventId };
    try {
      const issue = await prisma.issue.findFirst({ where });
      if (!issue) return res.status(404).json({ error: "Issue not found." });
      if (
        issue.status !== "Open" &&
        (starting || issue.status !== "In_Progress")
      )
        return res
          .status(409)
          .json({
            error: "Issue status changed. Refresh to see the latest status.",
          });
      const updated = await prisma.issue.update({
        where: { ...where, status: issue.status },
        data: starting
          ? { status }
          : {
              status,
              mandatoryResolutionFeedback: feedback,
              resolvedAt: new Date(),
            },
        include: issueInclude,
      });
      return res.json({ issue: updated });
    } catch (error) {
      if (error.code === "P2025")
        return res
          .status(409)
          .json({
            error: "Issue status changed. Refresh to see the latest status.",
          });
      return res.status(500).json({ error: "Failed to update issue." });
    }
  },
);

export default router;
