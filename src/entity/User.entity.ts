import { SubscriptionPlan } from 'src/dtos/enums/subscription-plain.enum';
import { UserRole } from 'src/dtos/enums/user-role.enum';
import {
  Check,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { SubscriptionEntity } from './subscription.entity';
import { SubscriptionStatus } from 'src/dtos/enums/SubscriptionStatus.enum';

@Entity('users')
@Check('CHK_users_credits_non_negative', '"credits" >= 0')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'varchar',
    length: 120,
  })
  name: string;

  @Index({ unique: true })
  @Column({
    type: 'varchar',
    length: 255,
  })
  email: string;

  /*
   * Nunca armazene a senha original.
   * select: false impede que o hash apareça nas consultas comuns.
   */
  @Column({
    type: 'varchar',
    length: 255,
    select: false,
  })
  passwordHash: string;

  @Column({
    type: 'enum',
    enum: UserRole,
    enumName: 'user_role_enum',
    default: UserRole.USER,
  })
  role: UserRole;

  @Column({
    type: 'enum',
    enum: SubscriptionPlan,
    enumName: 'subscription_plan_enum',
    default: SubscriptionPlan.FREE,
  })
  subscriptionPlan: SubscriptionPlan;

  @OneToMany(() => SubscriptionEntity, (subscription) => subscription.user)
  subscriptions: SubscriptionEntity[];

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    enumName: 'subscription_status_enum',
    default: SubscriptionStatus.INACTIVE,
  })
  subscriptionStatus: SubscriptionStatus;

  /*
   * Quantidade de gerações disponíveis.
   */
  @Column({
    type: 'integer',
    default: 0,
  })
  credits: number;

  /*
   * Data em que os créditos foram adicionados,
   * renovados ou modificados pela última vez.
   */
  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  creditsUpdatedAt: Date | null;

  /*
   * Data em que a assinatura atual perde a validade.
   */
  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  subscriptionExpiresAt: Date | null;

  /*
   * Quando preenchido, indica que o usuário
   * confirmou ser dono daquele e-mail.
   */
  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  emailVerifiedAt: Date | null;

  @Column({
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  avatarUrl: string | null;

  @Column({
    type: 'boolean',
    default: true,
  })
  isActive: boolean;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  lastLoginAt: Date | null;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamptz',
  })
  updatedAt: Date;

  @DeleteDateColumn({
    type: 'timestamptz',
    nullable: true,
  })
  deletedAt: Date | null;
}
