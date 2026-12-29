import {
	Body,
	Controller,
	Delete,
	Get,
	Param,
	ParseArrayPipe,
	Post,
	Put,
	UploadedFile,
	UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiBody, ApiConsumes, ApiOperation, ApiResponse } from '@nestjs/swagger'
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
import { RawResponse } from 'src/common/decorators/raw-response.decorator'
import { Sortable } from 'src/common/decorators/sortable.decorator'
import { Sorting, SortingParams } from 'src/common/decorators/sorting.decorator'
import { UserAuth } from 'src/common/decorators/user-auth.decorator'
import { MAX_UPLOAD_BYTES } from 'src/common/uploads/uploads.service'
import { MAX_IMPORT_AREAS } from 'src/sections/areas/areas.service'
import { AcceptsCoordinateType } from 'src/sections/areas/decorators/accepts-coordinate-type.decorator'
import { AreaDto, AreaImageDto } from 'src/sections/areas/dto/area.dto'
import { AreaUserRefDto } from 'src/sections/areas/dto/create.area.dto'
import { ControllerResponse, PaginatedControllerResponse } from 'src/typings'
import { CreateUserAreaDto } from './dto/create.user-area.dto'
import { SetBuildersDto } from './dto/set.builders.dto'
import { UpdateUserAreaDto } from './dto/update.user-area.dto'
import { UserAreasService } from './user-areas.service'

/**
 * Handler order matters: `areas/images` has to be declared before `areas/:id`, or
 * the single-area route would swallow it.
 */
@Controller('users/me')
export class UserAreasController {
	constructor(private readonly userAreasService: UserAreasService) {}

	/**
	 * Returns the areas of the signed in user as GeoJSON.
	 */
	@Get('areas.geojson')
	@UserAuth('areas:read')
	@RawResponse()
	@ApiOperation({
		summary: 'Get Own Areas as GeoJSON',
		description:
			'Returns the areas the signed in user owns or builds on as a GeoJSON FeatureCollection. Answers raw GeoJSON rather than the standard envelope.',
	})
	@Filtered({
		fields: [
			{ name: 'finished', required: false, type: Boolean },
			{ name: 'active', required: false, type: Boolean },
			{ name: 'buildTeamId', required: false, type: String },
			{ name: 'props', required: false, type: Boolean },
		],
	})
	@ApiResponse({ status: 200, description: 'A GeoJSON FeatureCollection of the matching areas.' })
	async findAllGeoJson(@Filter() filter: FilterParams, @CurrentUser() user: AuthenticatedUser): ControllerResponse {
		const { props, ...areaFilter }: { props?: boolean } = filter.filter

		return await this.userAreasService.findAllGeoJson(user.id, areaFilter, Boolean(props))
	}

	/**
	 * Returns the areas of the signed in user.
	 */
	@Get('areas')
	@UserAuth('areas:read')
	@Paginated()
	@Sortable({
		defaultSortBy: 'createdAt',
		allowedFields: ['name', 'city', 'createdAt', 'size', 'buildings', 'finished', 'active'],
		defaultOrder: 'desc',
	})
	@Filtered({
		fields: [
			{ name: 'finished', required: false, type: Boolean },
			{ name: 'active', required: false, type: Boolean },
			{ name: 'buildTeamId', required: false, type: String },
		],
	})
	@ApiOperation({
		summary: 'Get Own Areas',
		description:
			'Returns the areas the signed in user owns or builds on. The ownerId tells which ones they can change.',
	})
	@ApiPaginatedResponseDto(AreaDto, { description: 'Success' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	async findAll(
		@Pagination() pagination: PaginationParams,
		@Sorting() sorting: SortingParams,
		@Filter() filter: FilterParams,
		@CurrentUser() user: AuthenticatedUser,
	): PaginatedControllerResponse {
		return await this.userAreasService.findAll(user.id, pagination, filter.filter, sorting.sortBy, sorting.order)
	}

	/**
	 * Returns the images of the areas of the signed in user.
	 */
	@Get('areas/images')
	@UserAuth('areas:read')
	@Paginated()
	@Filtered({ fields: [{ name: 'checked', required: false, type: Boolean }] })
	@ApiOperation({
		summary: 'Get Own Area Images',
		description: 'Lists the images of the areas the signed in user owns or builds on, newest first.',
	})
	@ApiPaginatedResponseDto(AreaImageDto, { description: 'Success' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	async findAllImages(
		@Pagination() pagination: PaginationParams,
		@Filter() filter: FilterParams,
		@CurrentUser() user: AuthenticatedUser,
	): PaginatedControllerResponse {
		const { checked }: { checked?: boolean } = filter.filter

		return await this.userAreasService.findAllImages(user.id, pagination, checked)
	}

	/**
	 * Returns a single area of the signed in user.
	 */
	@Get('areas/:id')
	@UserAuth('areas:read')
	@ApiOperation({
		summary: 'Get Own Area',
		description: 'Returns the area with the given ID and its builders, if the signed in user owns or builds on it.',
	})
	@ApiDefaultResponse(AreaDto, { description: 'Success' })
	@ApiErrorResponse({ status: 404, description: 'Area not found' })
	async findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser): ControllerResponse {
		return await this.userAreasService.findOne(user.id, id)
	}

	/**
	 * Creates an area owned by the signed in user.
	 */
	@Post('areas')
	@UserAuth('areas:write')
	@AcceptsCoordinateType()
	@ApiOperation({
		summary: 'Create Own Area',
		description:
			'Creates an area for one of the teams of the signed in user, who becomes its owner. GET /users/me/teams tells which teams allow this. Other users can be named as its builders. The building count and the geocoded location are filled in afterwards.',
	})
	@ApiDefaultResponse(AreaDto, { status: 201, description: 'Area created successfully.' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 404, description: 'BuildTeam or user not found' })
	async create(
		@Body() createUserAreaDto: CreateUserAreaDto,
		@CurrentUser() user: AuthenticatedUser,
	): ControllerResponse {
		return await this.userAreasService.create(user.id, createUserAreaDto)
	}

	/**
	 * Creates several areas owned by the signed in user.
	 */
	@Post('areas/import')
	@UserAuth('areas:write')
	@AcceptsCoordinateType()
	@ApiOperation({
		summary: 'Import Own Areas',
		description: `Creates several areas owned by the signed in user in one request. Either all of them are created or none. At most ${MAX_IMPORT_AREAS} areas can be sent at once. Unlike the import of a team, this never updates existing areas.`,
	})
	@ApiBody({ type: [CreateUserAreaDto] })
	@ApiDefaultResponse(AreaDto, { status: 201, isArray: true, description: 'Areas created successfully.' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 404, description: 'BuildTeam or user not found' })
	async importAreas(
		@Body(new ParseArrayPipe({ items: CreateUserAreaDto, whitelist: true, forbidNonWhitelisted: true }))
		createUserAreaDtos: CreateUserAreaDto[],
		@CurrentUser() user: AuthenticatedUser,
	): ControllerResponse {
		return await this.userAreasService.createMany(user.id, createUserAreaDtos)
	}

	/**
	 * Updates an area of the signed in user.
	 */
	@Put('areas/:id')
	@UserAuth('areas:write')
	@AcceptsCoordinateType()
	@ApiOperation({
		summary: 'Update Own Area',
		description:
			'Updates the area with the given ID if the signed in user owns it. When builders are given, they replace the current ones.',
	})
	@ApiDefaultResponse(AreaDto, { description: 'Success' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 404, description: 'Area or user not found' })
	async update(
		@Param('id') id: string,
		@Body() updateUserAreaDto: UpdateUserAreaDto,
		@CurrentUser() user: AuthenticatedUser,
	): ControllerResponse {
		return await this.userAreasService.update(user.id, id, updateUserAreaDto)
	}

	/**
	 * Deletes an area of the signed in user.
	 */
	@Delete('areas/:id')
	@UserAuth('areas:write')
	@ApiOperation({
		summary: 'Delete Own Area',
		description: 'Deletes the area with the given ID if the signed in user owns it.',
	})
	@ApiDefaultResponse(AreaDto, { description: 'Area deleted successfully.' })
	@ApiErrorResponse({ status: 404, description: 'Area not found' })
	async delete(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser): ControllerResponse {
		return await this.userAreasService.delete(user.id, id)
	}

	/**
	 * Replaces the builders of an area of the signed in user.
	 */
	@Put('areas/:id/builders')
	@UserAuth('areas:write')
	@ApiOperation({
		summary: 'Set Own Area Builders',
		description:
			'Replaces the builders of the area with the given ID if the signed in user owns it. Each builder is named by id, ssoId, discordId, minecraft or username.',
	})
	@ApiDefaultResponse(AreaDto, { description: 'Success' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 404, description: 'Area or user not found' })
	async setBuilders(
		@Param('id') id: string,
		@Body() setBuildersDto: SetBuildersDto,
		@CurrentUser() user: AuthenticatedUser,
	): ControllerResponse {
		return await this.userAreasService.setBuilders(user.id, id, setBuildersDto.builders)
	}

	/**
	 * Gives an area of the signed in user to someone else.
	 */
	@Put('areas/:id/transfer')
	@UserAuth('areas:write')
	@ApiOperation({
		summary: 'Transfer Own Area',
		description:
			'Gives the area with the given ID to another member of its build team, if the signed in user owns it. The new owner is named by id, ssoId, discordId, minecraft or username. The signed in user becomes one of its builders and can no longer change it.',
	})
	@ApiDefaultResponse(AreaDto, { description: 'Success' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 404, description: 'Area or user not found' })
	async transfer(
		@Param('id') id: string,
		@Body() newOwner: AreaUserRefDto,
		@CurrentUser() user: AuthenticatedUser,
	): ControllerResponse {
		return await this.userAreasService.transfer(user.id, id, newOwner)
	}

	/**
	 * Adds an image to an area of the signed in user.
	 */
	@Post('areas/:id/images')
	@UserAuth('areas:write')
	@UseInterceptors(FileInterceptor('image', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
	@ApiOperation({
		summary: 'Add Own Area Image',
		description: 'Adds an image to the area with the given ID if the signed in user owns it.',
	})
	@ApiConsumes('multipart/form-data')
	@ApiBody({
		schema: { type: 'object', required: ['image'], properties: { image: { type: 'string', format: 'binary' } } },
	})
	@ApiDefaultResponse(AreaImageDto, { status: 201, description: 'Image added successfully.' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 404, description: 'Area not found' })
	@ApiErrorResponse({ status: 413, description: 'Payload Too Large' })
	async addImage(
		@Param('id') id: string,
		@UploadedFile() image: Express.Multer.File | undefined,
		@CurrentUser() user: AuthenticatedUser,
	): ControllerResponse {
		return await this.userAreasService.addImage(user.id, id, image)
	}

	/**
	 * Removes an image from an area of the signed in user.
	 */
	@Delete('areas/:id/images/:imageId')
	@UserAuth('areas:write')
	@ApiOperation({
		summary: 'Delete Own Area Image',
		description:
			'Removes the image from the area with the given ID if the signed in user owns it. The image itself is deleted with it, unless a showcase still uses it.',
	})
	@ApiDefaultResponse(AreaImageDto, { description: 'Image deleted successfully.' })
	@ApiErrorResponse({ status: 404, description: 'Area or image not found' })
	async deleteImage(
		@Param('id') id: string,
		@Param('imageId') imageId: string,
		@CurrentUser() user: AuthenticatedUser,
	): ControllerResponse {
		return await this.userAreasService.deleteImage(user.id, id, imageId)
	}
}
