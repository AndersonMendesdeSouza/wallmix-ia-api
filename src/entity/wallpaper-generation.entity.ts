import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { GenerationType } from '../ia/enum/GenerationType';

export type GenerationStatus =
  'pending' | 'generating' | 'completed' | 'refund_pending' | 'failed';

export interface GeneratedWallpaper {
  success: boolean;
  type: GenerationType;
  backgroundId: string;
  image: {
    url: string;
    publicId: string;
    mimeType: string;
    size: number;
    width: number;
    height: number;
    format: string;
  };
}

@Entity('wallpaper_generations')
@Check(
  'CHK_wallpaper_generation_status',
  `"status" IN ('pending', 'generating', 'completed', 'refund_pending', 'failed')`,
)
export class WallpaperGeneration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  backgroundId: string;

  @Column({ type: 'varchar', length: 16 })
  type: GenerationType;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: GenerationStatus;

  @Column({ type: 'varchar', length: 64, nullable: true })
  photoHash: string | null;

  @Column({ type: 'jsonb', nullable: true })
  result: GeneratedWallpaper | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
