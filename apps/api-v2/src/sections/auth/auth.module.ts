import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from 'src/common/db/prisma.service';
import { AuthController } from './auth.controller';
import { ACCESS_TOKEN_LIFETIME, AuthService } from './auth.service';

@Module({
	controllers: [AuthController],
	providers: [AuthService, PrismaService],
	imports: [
		JwtModule.registerAsync({
			global: true,
			imports: [ConfigModule],
			inject: [ConfigService],
			useFactory: (configService: ConfigService) => ({
				secret: configService.getOrThrow<string>('JWT_SECRET'),
				signOptions: { issuer: 'api', expiresIn: ACCESS_TOKEN_LIFETIME },
			}),
		}),
	],
})
export class AuthModule {}
