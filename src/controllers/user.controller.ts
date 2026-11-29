import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  FileTypeValidator,
  Get,
  Param,
  ParseUUIDPipe,
  ParseFilePipe,
  Patch,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Post,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { UserRole } from 'src/dtos/enums/user-role.enum';
import { UpdateUserRequestDto } from 'src/dtos/request/update-user.request.dto';
import { UserResponseDto } from 'src/dtos/response/user.response.dto';
import { UsersService } from 'src/services/user.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get()
  findAll(): Promise<UserResponseDto[]> {
    return this.usersService.findAll();
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(
    @Param(
      'id',
      new ParseUUIDPipe({
        version: '4',
      }),
    )
    id: string,
    @CurrentUser() user: UserResponseDto,
  ): Promise<UserResponseDto> {
    if (user.role !== UserRole.ADMIN && user.id !== id) {
      throw new ForbiddenException('Você só pode consultar sua própria conta');
    }

    return this.usersService.findOne(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Delete(':id')
  deactivate(
    @Param(
      'id',
      new ParseUUIDPipe({
        version: '4',
      }),
    )
    id: string,
  ) {
    return this.usersService.deactivate(id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  @UseInterceptors(
    FileInterceptor('imagem', {
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
        fields: 2,
        fieldSize: 1024,
      },
    }),
  )
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: UserResponseDto,
    @Body() dto: UpdateUserRequestDto,
    @UploadedFile(
      new ParseFilePipe({
        fileIsRequired: false,
        validators: [
          new FileTypeValidator({
            fileType: /^image\/(jpeg|png|webp)$/,
            errorMessage: 'Envie uma imagem JPEG, PNG ou WebP válida.',
          }),
        ],
      }),
    )
    imagem?: Express.Multer.File,
  ): Promise<UserResponseDto> {
    if (user.role !== UserRole.ADMIN && user.id !== id) {
      throw new ForbiddenException('Você só pode atualizar sua própria conta');
    }

    return this.usersService.update(id, dto, imagem);
  }

  @UseGuards(JwtAuthGuard)
  @Post('activatePro')
  activatePro(@CurrentUser() user: UserResponseDto): Promise<UserResponseDto> {
    return this.usersService.activatePro(user.id);
  }
}
