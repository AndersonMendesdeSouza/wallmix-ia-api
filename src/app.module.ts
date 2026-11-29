import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { WallpapersModule } from './modules/wallpapers.module';
import { CloudinaryModule } from './cloudinary/cloudinary.module';
import { AiModule } from './ia/ai.module';
import { UsersModule } from './modules/user.module';
import { AuthModule } from './auth/modules/auth.module';
import { CreditPackagesModule } from './modules/credit-packages.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const databaseUrl = configService.get<string>('DATABASE_URL')?.trim();
        const connectionOptions = databaseUrl
          ? { url: databaseUrl }
          : {
              host: configService.getOrThrow<string>('DB_HOST'),
              port: Number(configService.getOrThrow<string>('DB_PORT')),
              username: configService.getOrThrow<string>('DB_USERNAME'),
              password: configService.getOrThrow<string>('DB_PASSWORD'),
              database: configService.getOrThrow<string>('DB_DATABASE'),
            };

        return {
          type: 'postgres',
          ...connectionOptions,
          autoLoadEntities: true,
          synchronize: true,
          uuidExtension: 'pgcrypto',
          installExtensions: false,
        };
      },
    }),
    WallpapersModule,
    CloudinaryModule,
    AiModule,
    UsersModule,
    AuthModule,
    CreditPackagesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
