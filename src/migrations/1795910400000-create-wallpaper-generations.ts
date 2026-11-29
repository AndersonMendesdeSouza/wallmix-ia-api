import { Table, TableCheck } from 'typeorm';
import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWallpaperGenerations1795910400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'wallpaper_generations',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'gen_random_uuid()',
          },
          { name: 'userId', type: 'uuid' },
          { name: 'backgroundId', type: 'uuid' },
          { name: 'type', type: 'varchar', length: '16' },
          {
            name: 'status',
            type: 'varchar',
            length: '16',
            default: "'pending'",
          },
          {
            name: 'photoHash',
            type: 'varchar',
            length: '64',
            isNullable: true,
          },
          { name: 'result', type: 'jsonb', isNullable: true },
          { name: 'createdAt', type: 'timestamptz', default: 'now()' },
          { name: 'updatedAt', type: 'timestamptz', default: 'now()' },
        ],
        checks: [
          new TableCheck({
            name: 'CHK_wallpaper_generation_status',
            expression: `"status" IN ('pending', 'generating', 'completed', 'refund_pending', 'failed')`,
          }),
        ],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('wallpaper_generations');
  }
}
