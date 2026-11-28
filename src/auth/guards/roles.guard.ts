import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserResponseDto } from '../../dtos/response/user.response.dto';
import { UserRole } from 'src/dtos/enums/user-role.enum';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const allowedRoles =
      this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);

    if (!allowedRoles?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{
      user?: UserResponseDto;
    }>();

    if (!request.user) {
      return false;
    }

    const hasPermission = allowedRoles.includes(
      request.user.role,
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        'Você não possui permissão para acessar este recurso',
      );
    }

    return true;
  }
}