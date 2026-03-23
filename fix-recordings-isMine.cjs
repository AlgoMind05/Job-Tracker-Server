const { PrismaClient } = require("@prisma/client");

const needle = "Bandra Tech Solutions (Fake)";

async function main() {
  const prisma = new PrismaClient();
  try {
    const where = {
      OR: [
        { title: { contains: needle } },
        { description: { contains: needle } },
      ],
    };

    const matches = await prisma.recording.count({ where });
    if (!matches) {
      console.log(`No recordings matched "${needle}". No changes made.`);
      process.exitCode = 2;
      return;
    }

    const total = await prisma.recording.count();
    await prisma.recording.updateMany({ data: { isMine: false } });
    const upd = await prisma.recording.updateMany({ where, data: { isMine: true } });
    const mineNow = await prisma.recording.count({ where: { isMine: true } });

    console.log(
      JSON.stringify(
        { total, matched: matches, setMine: upd.count, mineNow },
        null,
        2,
      ),
    );

    const examples = await prisma.recording.findMany({
      where: { isMine: true },
      select: { id: true, title: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    console.log("Mine examples:", examples);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

