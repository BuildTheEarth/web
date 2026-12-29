import { Controller, Delete, Get, Param } from '@nestjs/common'
import { ApiOperation, ApiParam } from '@nestjs/swagger'
import { ApiDefaultResponse, ApiErrorResponse } from 'src/common/decorators/api-response.decorator'
import { AuthenticatedUser, CurrentUser } from 'src/common/decorators/current-user.decorator'
import { UserAuth } from 'src/common/decorators/user-auth.decorator'
import { MemberDto } from 'src/sections/members/dto/member.dto'
import { ControllerResponse } from 'src/typings'
import { UserTeamDto } from './dto/user-team.dto'
import { UserTeamsService } from './user-teams.service'

@Controller('users/me/teams')
export class UserTeamsController {
	constructor(private readonly userTeamsService: UserTeamsService) {}

	/**
	 * Returns the teams of the signed in user.
	 */
	@Get()
	@UserAuth('teams:read')
	@ApiOperation({
		summary: 'Get Own Teams',
		description:
			'Returns the build teams the signed in user is a member of, created or has permissions in, and whether they can create areas there.',
	})
	@ApiDefaultResponse(UserTeamDto, { isArray: true })
	async findAll(@CurrentUser() user: AuthenticatedUser): ControllerResponse {
		return await this.userTeamsService.findAll(user.id)
	}

	/**
	 * Takes the signed in user out of a team.
	 */
	@Delete(':teamId')
	@UserAuth('teams:write')
	@ApiOperation({
		summary: 'Leave Team',
		description:
			'Takes the signed in user out of the build team, along with their permissions there. Their areas are kept. The creator of a team cannot leave it.',
	})
	@ApiParam({ name: 'teamId', description: 'The ID of the build team to leave.' })
	@ApiDefaultResponse(MemberDto, { description: 'Left the team successfully.' })
	@ApiErrorResponse({ status: 404, description: 'Not a member of this build team' })
	async leave(@Param('teamId') teamId: string, @CurrentUser() user: AuthenticatedUser): ControllerResponse {
		return await this.userTeamsService.leave(user.id, teamId)
	}
}
