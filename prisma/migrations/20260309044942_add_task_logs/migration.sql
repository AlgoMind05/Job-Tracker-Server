-- CreateTable
CREATE TABLE "TaskLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "logDate" TEXT NOT NULL,
    "workTimeHours" REAL NOT NULL,
    "techCallCount" INTEGER NOT NULL,
    "hrCallCount" INTEGER NOT NULL,
    "bidCount" INTEGER NOT NULL,
    "englishStudy" TEXT NOT NULL DEFAULT '',
    "techStudy" TEXT NOT NULL DEFAULT '',
    "other" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TaskLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "TaskLog_userId_idx" ON "TaskLog"("userId");

-- CreateIndex
CREATE INDEX "TaskLog_userId_logDate_idx" ON "TaskLog"("userId", "logDate");

-- CreateIndex
CREATE UNIQUE INDEX "TaskLog_userId_logDate_key" ON "TaskLog"("userId", "logDate");
