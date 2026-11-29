import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('credit_packages')
export class CreditPackageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'varchar',
    length: 100,
  })
  name: string;

  @Column({
    type: 'int',
  })
  credits: number;

  @Column({
    type: 'int',
  })
  priceInCents: number;

  /*
   * ID do produto cadastrado na Google Play.
   * Exemplo: wallmix_credits_10
   */
  @Column({
    type: 'varchar',
    length: 150,
    unique: true,
    nullable: true,
  })
  googleProductId: string | null;

  @Column({
    type: 'boolean',
    default: true,
  })
  isActive: boolean;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamptz',
  })
  updatedAt: Date;
}
