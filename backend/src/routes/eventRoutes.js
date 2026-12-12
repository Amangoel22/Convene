// Purpose: eventRoutes implements this source module.
import express from "express";
import { stageTimes } from "../utils/schedule.js";
import { organizingEventIds } from "../utils/organizingTeam.js";
import { prisma } from "../config/prisma.js";
import { authenticate, authorizeEventMembership } from "../middlewares/auth.js";

const router = express.Router();
// Handles router.get.
router.get("/", authenticate, async (req, res) => {
  try {
    const memberships = await prisma.eventMembership.findMany({
      where: { userId: req.user.id },
      include: {
        event: {
          include: {
            stages: {
              include: {
                venue: {
                  include: { images: { orderBy: { sortOrder: "asc" } } },
                },
              },
              orderBy: { stageOrder: "asc" },
            },
            venues: { include: { images: { orderBy: { sortOrder: "asc" } } } },
            orgAccess: {
              where: { userId: req.user.id },
              select: { accessLevel: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    const staffEvents = await organizingEventIds(req.user.id, memberships);
    return res.json({
      events: memberships.map((membership) => {
        const { orgAccess, ...event } = membership.event;
        const accessLevel = orgAccess[0]?.accessLevel || "member";
        return {
          ...event,
          userRole: membership.role,
          accessLevel,
          isOrganizingTeam: staffEvents.has(event.id),
        };
      }),
    });
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Failed to fetch events.", details: error.message });
  }
});

// Handles router.post.
router.post("/", authenticate, async (req, res) => {
  const {
    name,
    type,
    startDate,
    endDate,
    startTime,
    endTime,
    durationDisplay,
    primaryLocation,
    stages,
  } = req.body;
  if (!name || !type || !startDate || !endDate || !startTime || !endTime)
    return res
      .status(400)
      .json({ error: "Name, type, dates, and times are required." });
  try {
    const schedule = (Array.isArray(stages) ? stages : []).map(
      (stage, index) => ({
        title: stage.title?.trim(),
        stageOrder: Number.isInteger(stage.order) ? stage.order : index + 1,
        location: stage.location?.trim(),
        ...stageTimes(stage, startDate),
      }),
    );
    if (schedule.some((stage) => !stage.title))
      return res.status(400).json({ error: "Stage titles are required." });

    const event = await prisma.$transaction(async (tx) => {
      const locations = [
        ...new Set(schedule.map((s) => s.location).filter(Boolean)),
      ];
      const created = await tx.event.create({
        data: {
          name,
          type,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          startTime,
          endTime,
          durationDisplay: durationDisplay || "1 Day",
          primaryLocation: primaryLocation || null,
          memberships: { create: { userId: req.user.id, role: "organizer" } },
          orgAccess: { create: { userId: req.user.id, accessLevel: "lead" } },
          venues: { create: locations.map((name) => ({ name })) },
        },
        include: { venues: true },
      });
      const venueIds = new Map(created.venues.map((v) => [v.name, v.id]));
      if (schedule.length) {
        await tx.stage.createMany({
          data: schedule.map(({ location, ...stage }) => ({
            ...stage,
            eventId: created.id,
            venueId: venueIds.get(location) ?? null,
            status: "Upcoming",
          })),
        });
      }
      const saved = await tx.stage.findMany({
        where: { eventId: created.id },
        include: { venue: true },
        orderBy: { stageOrder: "asc" },
      });
      return {
        ...created,
        stages: saved.map((s) => ({ ...s, location: s.venue?.name || "" })),
      };
    });
    return res.status(201).json({
      message: "Event created successfully.",
      event: {
        ...event,
        userRole: "organizer",
        accessLevel: "lead",
        isOrganizingTeam: true,
      },
    });
  } catch (error) {
    if (error.statusCode === 400)
      return res.status(400).json({ error: error.message });
    return res
      .status(500)
      .json({ error: "Failed to create event.", details: error.message });
  }
});

// Handles router.get.
router.get(
  "/:eventId",
  authenticate,
  authorizeEventMembership(),
  async (req, res) => {
    try {
      const staffEvents = await organizingEventIds(req.user.id, [
        req.eventMembership,
      ]);
      const isOrganizingTeam = staffEvents.has(req.eventId);
      const event = await prisma.event.findUnique({
        where: { id: req.params.eventId },
        include: {
          venues: { include: { images: { orderBy: { sortOrder: "asc" } } } },
          orgAccess: {
            where: { userId: req.user.id },
            select: { accessLevel: true },
          },
          participantTeams: isOrganizingTeam && {
            include: {
              members: {
                include: {
                  user: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      phone: true,
                      avatarUrl: true,
                    },
                  },
                },
              },
            },
          },
          participants: isOrganizingTeam && {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  phone: true,
                  avatarUrl: true,
                },
              },
            },
          },
          stages: {
            include: { venue: { include: { images: true } } },
            orderBy: { stageOrder: "asc" },
          },
        },
      });
      if (!event) return res.status(404).json({ error: "Event not found." });
      const { orgAccess, ...eventData } = event;
      // Imported participant rows may point at disabled placeholders.
      // Return only registration status, never password hashes.
      const people = [
        ...(event.participants || []),
        ...(event.participantTeams || []).flatMap((team) => team.members),
      ];
      if (people.length) {
        const disabled = await prisma.user.findMany({
          where: {
            id: { in: [...new Set(people.map((person) => person.userId))] },
            passwordHash: "disabled",
          },
          select: { id: true },
        });
        const pending = new Set(disabled.map((user) => user.id));
        for (const person of people)
          if (person.user)
            person.user.registered = !pending.has(person.user.id);
      }
      return res.json({
        event: eventData,
        isOrganizingTeam,
        userRole: req.eventMembership.role,
        accessLevel: orgAccess[0]?.accessLevel || "member",
      });
    } catch (error) {
      return res
        .status(500)
        .json({ error: "Failed to fetch event.", details: error.message });
    }
  },
);
export default router;
