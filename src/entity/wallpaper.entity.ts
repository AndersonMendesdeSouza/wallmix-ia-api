import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('wallpapers')
export class Wallpaper {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'varchar', length: 255 })
  category: string;

  @Column({ type: 'text' })
  keywords: string;

  @Column({ type: 'text' })
  imageUrl: string;

  @Column({ type: 'text' })
  imagePublicId: string;

  @Column({ type: 'text' })
  thumbnailUrl: string;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
