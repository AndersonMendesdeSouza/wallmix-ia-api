import { CreditPackageEntity } from '../../entity/credit.package.entity';

export class CreditPackageResponseDto {
  id: string;
  name: string;
  credits: number;
  priceInCents: number;
  googleProductId: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;

  constructor(creditPackage: CreditPackageEntity) {
    this.id = creditPackage.id;
    this.name = creditPackage.name;
    this.credits = creditPackage.credits;
    this.priceInCents = creditPackage.priceInCents;
    this.googleProductId = creditPackage.googleProductId;
    this.isActive = creditPackage.isActive;
    this.createdAt = creditPackage.createdAt;
    this.updatedAt = creditPackage.updatedAt;
  }
}
