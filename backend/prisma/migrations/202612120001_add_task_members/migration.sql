-- CreateTable
CREATE TABLE "_AdditionalTaskMembers" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_AdditionalTaskMembers_AB_unique" ON "_AdditionalTaskMembers"("A", "B");

-- CreateIndex
CREATE INDEX "_AdditionalTaskMembers_B_index" ON "_AdditionalTaskMembers"("B");

-- AddForeignKey
ALTER TABLE "_AdditionalTaskMembers" ADD CONSTRAINT "_AdditionalTaskMembers_A_fkey" FOREIGN KEY ("A") REFERENCES "org_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AdditionalTaskMembers" ADD CONSTRAINT "_AdditionalTaskMembers_B_fkey" FOREIGN KEY ("B") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Assignment data is accessed through the authenticated organizer API.
ALTER TABLE "_AdditionalTaskMembers" ENABLE ROW LEVEL SECURITY;
