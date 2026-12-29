import { Module } from '@nestjs/common'
import { PrismaService } from 'src/common/db/prisma.service'
import { AreasModule } from '../areas/areas.module'
import { MembersModule } from '../members/members.module'
import { UserAreasController } from './areas/user-areas.controller'
import { UserAreasService } from './areas/user-areas.service'
import { UserTeamsController } from './teams/user-teams.controller'
import { UserTeamsService } from './teams/user-teams.service'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
	imports: [AreasModule, MembersModule],
	controllers: [UsersController, UserTeamsController, UserAreasController],
	providers: [UsersService, UserTeamsService, UserAreasService, PrismaService],
})
export class UsersModule {}
