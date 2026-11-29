import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../dtos/enums/user-role.enum';
import { CreditPackageRequestDto } from '../dtos/request/credit-package-request.dto';
import { CreditPackageResponseDto } from '../dtos/response/credit-package-response.dto';
import { CreditPackagesService } from '../services/credit-packages.service';

@Controller('credit-packages')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class CreditPackagesController {
  constructor(private readonly creditPackagesService: CreditPackagesService) {}

  @Post()
  create(
    @Body() dto: CreditPackageRequestDto,
  ): Promise<CreditPackageResponseDto> {
    return this.creditPackagesService.create(dto);
  }

  @Get()
  findAll(): Promise<CreditPackageResponseDto[]> {
    return this.creditPackagesService.findAll();
  }
}
