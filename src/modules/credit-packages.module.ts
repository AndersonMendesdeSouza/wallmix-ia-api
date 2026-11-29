import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CreditPackagesController } from '../controllers/credit-packages.controller';
import { CreditPackageEntity } from '../entity/credit.package.entity';
import { CreditPackagesService } from '../services/credit-packages.service';

@Module({
  imports: [TypeOrmModule.forFeature([CreditPackageEntity])],
  controllers: [CreditPackagesController],
  providers: [CreditPackagesService],
})
export class CreditPackagesModule {}
