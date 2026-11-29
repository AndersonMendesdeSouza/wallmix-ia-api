import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './User.entity';
import { SubscriptionProvider } from 'src/dtos/enums/SubscriptionProvider.enum';
import { SubscriptionStatus } from 'src/dtos/enums/SubscriptionStatus.enum';

@Entity('subscriptions')
@Index(['userId', 'status'])
export class SubscriptionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, (user) => user.subscriptions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({
    type: 'enum',
    enum: SubscriptionProvider,
    default: SubscriptionProvider.GOOGLE_PLAY,
  })
  provider: SubscriptionProvider;

  /*
   * ID do produto de assinatura configurado na Google Play.
   * Exemplo: wallmix_pro
   */
  @Column({
    type: 'varchar',
    length: 150,
  })
  productId: string;

  /*
   * ID do plano base mensal configurado na Google Play.
   * Exemplo: monthly
   */
  @Column({
    type: 'varchar',
    length: 150,
    nullable: true,
  })
  basePlanId: string | null;

  /*
   * Token retornado pela Google Play após a compra.
   * O token deve ser validado no backend.
   *
   * select: false evita que ele apareça em consultas normais.
   */
  @Column({
    type: 'text',
    unique: true,
    select: false,
  })
  purchaseToken: string;

  /*
   * ID mais recente da compra ou renovação.
   * Exemplo: GPA.1234-5678-9012-34567
   */
  @Column({
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  latestOrderId: string | null;

  /*
   * Última ordem que já entregou os 10 créditos mensais.
   *
   * Impede a mesma renovação de adicionar créditos
   * mais de uma vez.
   */
  @Column({
    type: 'varchar',
    length: 200,
    nullable: true,
    unique: true,
  })
  lastCreditsOrderId: string | null;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.INACTIVE,
  })
  status: SubscriptionStatus;

  /*
   * Indica se a compra foi reconhecida na Google Play.
   */
  @Column({
    type: 'boolean',
    default: false,
  })
  acknowledged: boolean;

  /*
   * Indica se haverá renovação automática.
   *
   * false não significa necessariamente que o acesso acabou.
   * O usuário pode ter cancelado, mas continuar Pro até expiresAt.
   */
  @Column({
    type: 'boolean',
    default: false,
  })
  autoRenewEnabled: boolean;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  startedAt: Date | null;

  /*
   * Data até quando os recursos Pro ficam disponíveis.
   */
  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  expiresAt: Date | null;

  /*
   * Preenchido quando o cancelamento for identificado.
   *
   * Mesmo cancelada, a assinatura pode permanecer ativa
   * até a data expiresAt.
   */
  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  canceledAt: Date | null;

  /*
   * Última vez que o backend consultou a Google Play
   * para confirmar o estado da assinatura.
   */
  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  lastVerifiedAt: Date | null;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamptz',
  })
  updatedAt: Date;
}
