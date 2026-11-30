import { MigrationInterface, QueryRunner } from 'typeorm';

const INDEXES = [
  {
    name: 'IDX_reports_state_submitted_id',
    sql: `CREATE INDEX IF NOT EXISTS "IDX_reports_state_submitted_id" ON "reports" ("state", "submitted_at" DESC, "id" DESC)`,
  },
  {
    name: 'IDX_reports_coordinates_geography_gist',
    sql: `CREATE INDEX IF NOT EXISTS "IDX_reports_coordinates_geography_gist" ON "reports" USING gist ((coordinates_or_area::geography))`,
  },
  {
    name: 'IDX_notification_subscription_areas_user_category',
    sql: `CREATE INDEX IF NOT EXISTS "IDX_notification_subscription_areas_user_category" ON "notification_subscription_areas" ("user_id", "category")`,
  },
  {
    name: 'UQ_notification_subscription_areas_primary',
    sql: `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_notification_subscription_areas_primary" ON "notification_subscription_areas" ("user_id", "category") WHERE "is_primary" = true`,
  },
  {
    name: 'IDX_notification_subscription_areas_location_gist',
    sql: `CREATE INDEX IF NOT EXISTS "IDX_notification_subscription_areas_location_gist" ON "notification_subscription_areas" USING gist ((ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography))`,
  },
];

export class Phase1AreasAndIndexes1794979100000 implements MigrationInterface {
  name = 'Phase1AreasAndIndexes1794979100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "notification_subscription_areas" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "category" character varying(50) NOT NULL,
        "name" character varying(100),
        "latitude" double precision NOT NULL,
        "longitude" double precision NOT NULL,
        "radius_km" double precision NOT NULL,
        "is_primary" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notification_subscription_areas" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'FK_notification_subscription_areas_parent'
        ) THEN
          ALTER TABLE "notification_subscription_areas"
          ADD CONSTRAINT "FK_notification_subscription_areas_parent"
          FOREIGN KEY ("user_id", "category")
          REFERENCES "notification_subscriptions" ("user_id", "category")
          ON DELETE CASCADE ON UPDATE NO ACTION;
        END IF;
      END
      $$
    `);
    for (const index of INDEXES) await queryRunner.query(index.sql);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const index of [...INDEXES].reverse())
      await queryRunner.query(`DROP INDEX IF EXISTS "${index.name}"`);
    await queryRunner.query(`
      ALTER TABLE "notification_subscription_areas"
      DROP CONSTRAINT IF EXISTS "FK_notification_subscription_areas_parent"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "notification_subscription_areas"`);
  }
}
