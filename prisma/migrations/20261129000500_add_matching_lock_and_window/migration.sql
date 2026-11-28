-- CreateEnum
CREATE TYPE "MatchingStatus" AS ENUM ('IDLE', 'RUNNING', 'COMPLETED');

-- AlterTable
ALTER TABLE "system_settings" ADD COLUMN "matching_start_at" TIMESTAMP(3),
ADD COLUMN "matching_end_at" TIMESTAMP(3),
ADD COLUMN "matching_status" "MatchingStatus" NOT NULL DEFAULT 'IDLE',
ADD COLUMN "executed_by_id" TEXT,
ADD COLUMN "executed_at" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_executed_by_id_fkey" FOREIGN KEY ("executed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
