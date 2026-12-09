import { MigrationInterface, QueryRunner } from 'typeorm';

const INDEXES = [
  {
    name: 'IDX_reports_state_code_submitted_id',
    sql: `CREATE INDEX IF NOT EXISTS "IDX_reports_state_code_submitted_id" ON "reports" ("state_code", "submitted_at" DESC, "id" DESC) WHERE "state_code" IS NOT NULL`,
  },
  {
    name: 'IDX_reports_lga_id_submitted_id',
    sql: `CREATE INDEX IF NOT EXISTS "IDX_reports_lga_id_submitted_id" ON "reports" ("lga_id", "submitted_at" DESC, "id" DESC) WHERE "lga_id" IS NOT NULL`,
  },
  {
    name: 'IDX_reports_ward_id_submitted_id',
    sql: `CREATE INDEX IF NOT EXISTS "IDX_reports_ward_id_submitted_id" ON "reports" ("ward_id", "submitted_at" DESC, "id" DESC) WHERE "ward_id" IS NOT NULL`,
  },
];

export class NationalGeography1794979200000 implements MigrationInterface {
  name = 'NationalGeography1794979200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "state_code" character varying(2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "lga_id" character varying(8)`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "ward_id" character varying(12)`,
    );
    for (const index of INDEXES) await queryRunner.query(index.sql);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const index of [...INDEXES].reverse())
      await queryRunner.query(`DROP INDEX IF EXISTS "${index.name}"`);
    await queryRunner.query(
      `ALTER TABLE "reports" DROP COLUMN IF EXISTS "ward_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" DROP COLUMN IF EXISTS "lga_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reports" DROP COLUMN IF EXISTS "state_code"`,
    );
  }
}
