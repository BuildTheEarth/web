import { Module } from '@nestjs/common'
import { PrismaService } from 'src/common/db/prisma.service'
import { MembersModule } from '../members/members.module'
import { UserTeamsController } from './teams/user-teams.controller'
import { UserTeamsService } from './teams/user-teams.service'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
	imports: [MembersModule],
	controllers: [UsersController, UserTeamsController],
	providers: [UsersService, UserTeamsService, PrismaService],
})
export class UsersModule {}
