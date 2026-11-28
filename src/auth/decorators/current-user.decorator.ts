import {
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import { UserResponseDto } from '../../dtos/response/user.response.dto';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest<{
      user: UserResponseDto;
    }>();

    return request.user;
  },
);