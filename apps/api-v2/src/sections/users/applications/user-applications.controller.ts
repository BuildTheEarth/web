import { Body, Controller, Get, Param, Post } from '@nestjs/common'
import { ApiOperation } from '@nestjs/swagger'
import { ApplicationStatus } from '@repo/db'
import {
	ApiDefaultResponse,
	ApiErrorResponse,
	ApiPaginatedResponseDto,
} from 'src/common/decorators/api-response.decorator'
import { AuthenticatedUser, CurrentUser } from 'src/common/decorators/current-user.decorator'
import { Filter, FilterParams } from 'src/common/decorators/filter.decorator'
import { Filtered } from 'src/common/decorators/filtered.decorator'
import { Paginated } from 'src/common/decorators/paginated.decorator'
import { Pagination, PaginationParams } from 'src/common/decorators/pagination.decorator'
import { Sortable } from 'src/common/decorators/sortable.decorator'
import { Sorting, SortingParams } from 'src/common/decorators/sorting.decorator'
import { UserAuth } from 'src/common/decorators/user-auth.decorator'
import { ControllerResponse, PaginatedControllerResponse } from 'src/typings'
import { CreateUserApplicationDto } from './dto/create.user-application.dto'
import { UserApplicationDetailsDto, UserApplicationDto } from './dto/user-application.dto'
import { UserApplicationsService } from './user-applications.service'

@Controller('users/me/applications')
export class UserApplicationsController {
	constructor(private readonly userApplicationsService: UserApplicationsService) {}

	/**
	 * Returns the applications of the signed in user.
	 */
	@Get()
	@UserAuth('applications:read')
	@Paginated()
	@Sortable({
		defaultSortBy: 'createdAt',
		allowedFields: ['createdAt', 'reviewedAt', 'status', 'trial'],
		defaultOrder: 'desc',
	})
	@Filtered({
		fields: [
			{ name: 'buildteamId', required: false, type: String },
			{ name: 'status', required: false, type: String, enum: ApplicationStatus },
			{ name: 'trial', required: false, type: Boolean },
		],
	})
	@ApiOperation({
		summary: 'Get Own Applications',
		description: 'Returns the applications the signed in user submitted.',
	})
	@ApiPaginatedResponseDto(UserApplicationDto, { description: 'Success' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	async findAll(
		@Pagination() pagination: PaginationParams,
		@Sorting() sorting: SortingParams,
		@Filter() filter: FilterParams,
		@CurrentUser() user: AuthenticatedUser,
	): PaginatedControllerResponse {
		return await this.userApplicationsService.findAll(user.id, pagination, filter.filter, sorting.sortBy, sorting.order)
	}

	/**
	 * Returns a single application of the signed in user.
	 */
	@Get(':id')
	@UserAuth('applications:read')
	@ApiOperation({
		summary: 'Get Own Application',
		description: 'Returns the application with the given ID and its answers, if the signed in user submitted it.',
	})
	@ApiDefaultResponse(UserApplicationDetailsDto, { description: 'Success' })
	@ApiErrorResponse({ status: 404, description: 'Application not found' })
	async findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser): ControllerResponse {
		return await this.userApplicationsService.findOne(user.id, id)
	}

	/**
	 * Applies to a team as the signed in user.
	 */
	@Post()
	@UserAuth('applications:write')
	@ApiOperation({
		summary: 'Apply to Team',
		description:
			'Submits an application of the signed in user, by the same rules as the dashboard. A team that accepts everyone does so right away. An answer to a MINECRAFT question also becomes the Minecraft name of the profile, unless that one is verified.',
	})
	@ApiDefaultResponse(UserApplicationDetailsDto, { status: 201, description: 'Application submitted successfully.' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 404, description: 'BuildTeam not found' })
	@ApiErrorResponse({ status: 409, description: 'Already applied, or the team accepts no applications' })
	@ApiErrorResponse({ status: 503, description: 'Login server unavailable' })
	async create(
		@Body() createUserApplicationDto: CreateUserApplicationDto,
		@CurrentUser() user: AuthenticatedUser,
	): ControllerResponse {
		return await this.userApplicationsService.create(user, createUserApplicationDto)
	}
}
