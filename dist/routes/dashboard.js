import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/requireAuth.js";
export const dashboardRouter = Router();
function isoDateUTC(d) {
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}
function isoMonthUTC(d) {
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    return `${yyyy}-${mm}`;
}
function isoYearUTC(d) {
    return String(d.getUTCFullYear());
}
function parseISODateOrThrow(s) {
    // expects YYYY-MM-DD
    const d = new Date(`${s}T00:00:00.000Z`);
    if (Number.isNaN(d.getTime()))
        throw new Error("Invalid date");
    return d;
}
function clampRange(from, to) {
    if (from.getTime() > to.getTime())
        return { from: to, to: from };
    return { from, to };
}
dashboardRouter.get("/summary", requireAuth, async (req, res) => {
    const query = z
        .object({
        date: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        bucket: z.enum(["daily", "monthly", "yearly"]).optional(),
    })
        .safeParse(req.query);
    if (!query.success)
        return res.status(400).json({ error: query.error.flatten() });
    const bucket = query.data.bucket ?? "daily";
    const dateStr = query.data.date || isoDateUTC(new Date());
    const fromStr = query.data.from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const toStr = query.data.to || dateStr;
    let dayStart;
    let dayEnd;
    let from;
    let to;
    try {
        dayStart = new Date(`${dateStr}T00:00:00.000Z`);
        dayEnd = new Date(`${dateStr}T23:59:59.999Z`);
        from = parseISODateOrThrow(fromStr);
        to = new Date(`${toStr}T23:59:59.999Z`);
        ({ from, to } = clampRange(from, to));
    }
    catch {
        return res.status(400).json({ error: "Invalid date range" });
    }
    const members = await prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        select: { id: true, displayName: true, createdAt: true },
        take: 8,
    });
    // "Top member" by jobs created in last 30 days
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const counts = await prisma.job.groupBy({
        by: ["userId"],
        where: { createdAt: { gte: since } },
        // Prisma doesn't support ordering by _count._all in some versions; use a stable field count instead.
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 1,
    });
    const topMember = counts.length === 0
        ? null
        : await prisma.user.findUnique({
            where: { id: counts[0].userId },
            select: { id: true, displayName: true },
        });
    const topMemberCount = counts[0]?._count.id ?? 0;
    // Jobs applied by user (table)
    const appliedTodayCount = await prisma.job.count({
        where: { userId: req.user.id, createdAt: { gte: dayStart, lte: dayEnd } },
    });
    const appliedByUser = [
        {
            rank: 1,
            user: req.user.displayName,
            appliedCount: appliedTodayCount,
        },
    ];
    // Chart: jobs created over time for user (bucketed)
    const jobsInRange = await prisma.job.findMany({
        where: { userId: req.user.id, createdAt: { gte: from, lte: to } },
        select: { createdAt: true },
    });
    const countsByBucket = new Map();
    for (const j of jobsInRange) {
        const d = new Date(j.createdAt);
        const key = bucket === "daily" ? isoDateUTC(d) : bucket === "monthly" ? isoMonthUTC(d) : isoYearUTC(d);
        countsByBucket.set(key, (countsByBucket.get(key) ?? 0) + 1);
    }
    const series = [];
    if (bucket === "daily") {
        for (let d = new Date(from); d.getTime() <= to.getTime(); d = new Date(d.getTime() + 24 * 60 * 60 * 1000)) {
            const key = isoDateUTC(d);
            series.push({ bucket: key, count: countsByBucket.get(key) ?? 0 });
        }
    }
    else if (bucket === "monthly") {
        const start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
        const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
        for (let d = start; d.getTime() <= end.getTime(); d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
            const key = isoMonthUTC(d);
            series.push({ bucket: key, count: countsByBucket.get(key) ?? 0 });
        }
    }
    else {
        const startY = from.getUTCFullYear();
        const endY = to.getUTCFullYear();
        for (let y = startY; y <= endY; y++) {
            const key = String(y);
            series.push({ bucket: key, count: countsByBucket.get(key) ?? 0 });
        }
    }
    res.json({
        topMember: topMember ? { ...topMember, count: topMemberCount } : null,
        lastMembers: members.map((m) => ({ id: m.id, displayName: m.displayName })),
        appliedByUser,
        appliedSeries: series,
        defaultFrom: fromStr,
        defaultTo: toStr,
        date: dateStr,
        bucket,
    });
});
