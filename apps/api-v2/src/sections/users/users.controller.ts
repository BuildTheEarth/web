import { Body, Controller, Get, Put } from '@nestjs/common'
import { ApiOperation } from '@nestjs/swagger'
import { ApiDefaultResponse, ApiErrorResponse } from 'src/common/decorators/api-response.decorator'
import { AuthenticatedUser, CurrentUser } from 'src/common/decorators/current-user.decorator'
import { UserAuth } from 'src/common/decorators/user-auth.decorator'
import { ControllerResponse } from 'src/typings'
import { UpdateUserDto } from './dto/update.user.dto'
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

	/**
	 * Changes the username of the signed in user.
	 */
	@Put()
	@UserAuth('profile:write')
	@ApiOperation({ summary: 'Update Own Profile', description: 'Changes the username of the signed in user.' })
	@ApiDefaultResponse(UserDto)
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 409, description: 'Username already taken' })
	@ApiErrorResponse({ status: 503, description: 'Login server unavailable' })
	async updateProfile(
		@Body() updateUserDto: UpdateUserDto,
		@CurrentUser() user: AuthenticatedUser,
	): ControllerResponse {
		return await this.usersService.update(user, updateUserDto)
	}
}
