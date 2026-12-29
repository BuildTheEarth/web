import { Module } from '@nestjs/common'
import { PrismaService } from 'src/common/db/prisma.service'
import { DiscordService } from 'src/common/discord/discord.service'
import { ApplicationsModule } from '../applications/applications.module'
import { AreasModule } from '../areas/areas.module'
import { MembersModule } from '../members/members.module'
import { UserApplicationsController } from './applications/user-applications.controller'
import { UserApplicationsService } from './applications/user-applications.service'
import { UserAreasController } from './areas/user-areas.controller'
import { UserAreasService } from './areas/user-areas.service'
import { UserTeamsController } from './teams/user-teams.controller'
import { UserTeamsService } from './teams/user-teams.service'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
	imports: [ApplicationsModule, AreasModule, MembersModule],
	controllers: [UsersController, UserTeamsController, UserAreasController, UserApplicationsController],
	providers: [UsersService, UserTeamsService, UserAreasService, UserApplicationsService, DiscordService, PrismaService],
})
export class UsersModule {}
