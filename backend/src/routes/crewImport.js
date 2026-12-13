import multer from "multer";
import { prisma } from "../config/prisma.js";
import { createInviteKey } from "../utils/invites.js";
import { parseParticipantWorkbook } from "../utils/workbook.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
}).single("file");

// This creates new organizing teams only. Never alter an existing team or
// derive event permissions from a spreadsheet role.
export const importCrew = [
  upload,
  async (req, res, next) => {
    if (!req.file || !/\.(xlsx?|csv)$/i.test(req.file.originalname))
      return res
        .status(400)
        .json({ error: "Choose an XLSX, XLS or CSV workbook." });
    const { rows, errors } = parseParticipantWorkbook(req.file.buffer);
    const teams = new Map(),
      emails = new Set();
    for (const row of rows) {
      if (emails.has(row.email))
        errors.push(`Row ${row.rowNumber}: Duplicate crew email.`);
      emails.add(row.email);
      const team = teams.get(row.teamCode) || {
        name: row.teamName,
        members: [],
      };
      if (
        row.position === "leader" &&
        team.members.some((m) => m.role === "leader")
      )
        errors.push(`Row ${row.rowNumber}: Only one lead per team is allowed.`);
      team.members.push({
        eventId: req.eventId,
        name: row.participantName,
        phone: row.phone,
        invitedEmail: row.email,
        role: row.position,
        inviteKey: createInviteKey(),
      });
      teams.set(row.teamCode, team);
    }
    if (errors.length) return res.status(422).json({ errors });
    try {
      await prisma.$transaction(async (tx) => {
        for (const team of teams.values())
          await tx.orgTeam.create({
            data: {
              eventId: req.eventId,
              name: team.name,
              members: { create: team.members },
            },
          });
      });
      return res
        .status(201)
        .json({ teams: teams.size, participants: rows.length });
    } catch (err) {
      if (err.code === "P2002")
        return res
          .status(409)
          .json({
            error:
              "Team names must be unique. Add members to existing teams manually.",
          });
      next(err);
    }
  },
];
