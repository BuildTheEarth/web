import { Controller, Get } from '@nestjs/common'
import { ApiOperation } from '@nestjs/swagger'
import { ApiDefaultResponse } from 'src/common/decorators/api-response.decorator'
import { AuthenticatedUser, CurrentUser } from 'src/common/decorators/current-user.decorator'
import { UserAuth } from 'src/common/decorators/user-auth.decorator'
import { ControllerResponse } from 'src/typings'
import { UserDto } from './dto/user.dto'
import { UsersService } from './users.service'

@Controller('users/me')
export class UsersController {
	constructor(private readonly usersService: UsersService) {}

	/**
	 * Returns the profile of the signed in user.
	 */
	@Get()
	@UserAuth('profile:read')
	@ApiOperation({ summary: 'Get Own Profile', description: 'Returns the profile of the signed in user.' })
	@ApiDefaultResponse(UserDto)
	async getProfile(@CurrentUser() user: AuthenticatedUser): ControllerResponse {
		return await this.usersService.findOne(user.id)
	}
}
