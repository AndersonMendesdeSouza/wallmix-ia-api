import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreditPackageRequestDto } from '../dtos/request/credit-package-request.dto';
import { CreditPackageResponseDto } from '../dtos/response/credit-package-response.dto';
import { CreditPackageEntity } from '../entity/credit.package.entity';

@Injectable()
export class CreditPackagesService {
  constructor(
    @InjectRepository(CreditPackageEntity)
    private readonly creditPackagesRepository: Repository<CreditPackageEntity>,
  ) {}

  async create(
    dto: CreditPackageRequestDto,
  ): Promise<CreditPackageResponseDto> {
    const creditPackage = this.creditPackagesRepository.create({
      name: dto.name.trim(),
      credits: dto.credits,
      priceInCents: dto.priceInCents,
    });

    const savedCreditPackage =
      await this.creditPackagesRepository.save(creditPackage);
    return new CreditPackageResponseDto(savedCreditPackage);
  }

  async findAll(): Promise<CreditPackageResponseDto[]> {
    const creditPackages = await this.creditPackagesRepository.find({
      order: { createdAt: 'DESC' },
    });

    return creditPackages.map(
      (creditPackage) => new CreditPackageResponseDto(creditPackage),
    );
  }
}
