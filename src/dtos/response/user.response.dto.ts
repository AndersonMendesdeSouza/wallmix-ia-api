
import { User } from 'src/entity/User.entity';
import { SubscriptionPlan } from '../enums/subscription-plain.enum';
import { SubscriptionStatus } from '../enums/SubscriptionStatus.enum';
import { UserRole } from '../enums/user-role.enum';

export class UserResponseDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;

  subscriptionPlan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: Date | null;

  credits: number;
  creditsUpdatedAt: Date | null;

  emailVerifiedAt: Date | null;
  avatarUrl: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;

  createdAt: Date;
  updatedAt: Date;

  constructor(user: User) {
    this.id = user.id;
    this.name = user.name;
    this.email = user.email;
    this.role = user.role;

    this.subscriptionPlan =
      user.subscriptionPlan;

    this.subscriptionStatus =
      user.subscriptionStatus;

    this.subscriptionExpiresAt =
      user.subscriptionExpiresAt;

    this.credits = user.credits;
    this.creditsUpdatedAt =
      user.creditsUpdatedAt;

    this.emailVerifiedAt =
      user.emailVerifiedAt;

    this.avatarUrl = user.avatarUrl;
    this.isActive = user.isActive;
    this.lastLoginAt = user.lastLoginAt;

    this.createdAt = user.createdAt;
    this.updatedAt = user.updatedAt;
  }
}