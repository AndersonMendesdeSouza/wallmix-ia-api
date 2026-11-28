import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcrypt';
import { LoginRequestDto } from 'src/dtos/request/login.request.dto';
import { UserRequestDto } from 'src/dtos/request/user.request.dto';
import { UserResponseDto } from 'src/dtos/response/user.response.dto';
import { UsersService } from 'src/services/user.service';
import { JwtPayload } from '../interfaces/jwt-payload.interface';


@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: UserRequestDto) {
    const user = await this.usersService.create(dto);

    return {
      message: 'Conta criada com sucesso',
      user,
    };
  }

  async login(dto: LoginRequestDto) {
    const user = await this.usersService.findByEmailWithPassword(
      dto.email,
    );

    if (!user?.passwordHash) {
      throw new UnauthorizedException(
        'E-mail ou senha inválidos',
      );
    }

    const passwordMatches = await compare(
      dto.password,
      user.passwordHash,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException(
        'E-mail ou senha inválidos',
      );
    }

    await this.usersService.updateLastLogin(user.id);

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: '7d',
      user: new UserResponseDto(user),
    };
  }
}