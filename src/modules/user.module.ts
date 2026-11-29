import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CloudinaryModule } from 'src/cloudinary/cloudinary.module';
import { UsersController } from 'src/controllers/user.controller';
import { User } from 'src/entity/User.entity';
import { SubscriptionEntity } from 'src/entity/subscription.entity';
import { UsersService } from 'src/services/user.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, SubscriptionEntity]),
    CloudinaryModule,
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
