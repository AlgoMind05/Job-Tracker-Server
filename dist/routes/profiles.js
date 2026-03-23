import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/requireAuth.js";
export const profilesRouter = Router();
profilesRouter.get("/", requireAuth, async (req, res) => {
    const userId = req.user.id;
    // If this is a brand-new account, seed the first profile so the UI has a concrete example.
    // (User can edit/delete it any time.)
    const count = await prisma.profile.count({ where: { userId } });
    if (count === 0) {
        await prisma.profile.create({
            data: {
                userId,
                name: "Benjamin Dong",
                birthday: new Date("1996-02-22"),
                phone: "(843) 633-3986",
                ssn: "412797412",
                university: "Nanyang Technological University(NTU)",
                email: "hello@benjamindong.com",
                linkedin: "https://www.linkedin.com/in/benjamindong2/",
                address: "2520 N Sawyer Ave, Chicago, IL 60647",
            },
        });
    }
    const profiles = await prisma.profile.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
    res.json(profiles);
});
profilesRouter.post("/", requireAuth, async (req, res) => {
    const emptyToUndefined = (v) => (typeof v === "string" && v.trim() === "" ? undefined : v);
    const body = z
        .object({
        name: z.string().min(1).max(80),
        birthday: z.preprocess(emptyToUndefined, z.string().optional()),
        phone: z.preprocess(emptyToUndefined, z.string().max(80).optional()),
        ssn: z.preprocess(emptyToUndefined, z.string().max(80).optional()),
        university: z.preprocess(emptyToUndefined, z.string().max(160).optional()),
        email: z.preprocess(emptyToUndefined, z.string().email().max(160).optional()),
        linkedin: z.preprocess(emptyToUndefined, z.string().url().max(300).optional()),
        address: z.preprocess(emptyToUndefined, z.string().max(300).optional()),
    })
        .safeParse(req.body);
    if (!body.success)
        return res.status(400).json({ error: body.error.flatten() });
    const birthday = body.data.birthday ? new Date(body.data.birthday) : null;
    if (birthday && Number.isNaN(birthday.getTime()))
        return res.status(400).json({ error: "Invalid birthday" });
    const profile = await prisma.profile.create({
        data: {
            userId: req.user.id,
            name: body.data.name,
            birthday,
            phone: body.data.phone ?? null,
            ssn: body.data.ssn ?? null,
            university: body.data.university ?? null,
            email: body.data.email ?? null,
            linkedin: body.data.linkedin ?? null,
            address: body.data.address ?? null,
        },
    });
    res.json(profile);
});
profilesRouter.put("/:id", requireAuth, async (req, res) => {
    const emptyToUndefined = (v) => (typeof v === "string" && v.trim() === "" ? undefined : v);
    const body = z
        .object({
        name: z.string().min(1).max(80),
        birthday: z.preprocess(emptyToUndefined, z.string().optional()),
        phone: z.preprocess(emptyToUndefined, z.string().max(80).optional()),
        ssn: z.preprocess(emptyToUndefined, z.string().max(80).optional()),
        university: z.preprocess(emptyToUndefined, z.string().max(160).optional()),
        email: z.preprocess(emptyToUndefined, z.string().email().max(160).optional()),
        linkedin: z.preprocess(emptyToUndefined, z.string().url().max(300).optional()),
        address: z.preprocess(emptyToUndefined, z.string().max(300).optional()),
    })
        .safeParse(req.body);
    if (!body.success)
        return res.status(400).json({ error: body.error.flatten() });
    const birthday = body.data.birthday ? new Date(body.data.birthday) : null;
    if (birthday && Number.isNaN(birthday.getTime()))
        return res.status(400).json({ error: "Invalid birthday" });
    const updated = await prisma.profile.updateMany({
        where: { id: req.params.id, userId: req.user.id },
        data: {
            name: body.data.name,
            birthday,
            phone: body.data.phone ?? null,
            ssn: body.data.ssn ?? null,
            university: body.data.university ?? null,
            email: body.data.email ?? null,
            linkedin: body.data.linkedin ?? null,
            address: body.data.address ?? null,
        },
    });
    if (updated.count === 0)
        return res.status(404).json({ error: "Not found" });
    const profile = await prisma.profile.findUnique({ where: { id: req.params.id } });
    res.json(profile);
});
profilesRouter.delete("/:id", requireAuth, async (req, res) => {
    const deleted = await prisma.profile.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
    if (deleted.count === 0)
        return res.status(404).json({ error: "Not found" });
    res.json({ ok: true });
});
