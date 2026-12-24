import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AnonymousReports1797000000000 implements MigrationInterface {
  name = 'AnonymousReports1797000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "anonymous" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reports_anonymous_submitted_id" ON "reports" ("anonymous", "submitted_at" DESC)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_reports_anonymous_submitted_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" DROP COLUMN IF EXISTS "anonymous"`,
    );
  }
}
