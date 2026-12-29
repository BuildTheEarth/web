import { Module } from '@nestjs/common';
import { S3Service } from 'src/common/db/external/s3.service';
import { PrismaService } from 'src/common/db/prisma.service';
import { UploadsService } from 'src/common/uploads/uploads.service';
import { AreasController } from './areas.controller';
import { AreasService } from './areas.service';

@Module({
	controllers: [AreasController],
	providers: [AreasService, UploadsService, S3Service, PrismaService],
	exports: [AreasService],
})
export class AreasModule {}
