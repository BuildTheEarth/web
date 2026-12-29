import {
	applyDecorators,
	Body,
	Controller,
	Delete,
	Get,
	Param,
	ParseArrayPipe,
	Post,
	Put,
	Query,
	Req,
	UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { Request } from 'express';
import {
	ApiDefaultResponse,
	ApiErrorResponse,
	ApiPaginatedResponseDto,
} from 'src/common/decorators/api-response.decorator';
import { Filter, FilterParams } from 'src/common/decorators/filter.decorator';
import { Filtered } from 'src/common/decorators/filtered.decorator';
import { OptionalAuth } from 'src/common/decorators/optional-auth.decorator';
import { Paginated } from 'src/common/decorators/paginated.decorator';
import { Pagination, PaginationParams } from 'src/common/decorators/pagination.decorator';
import { RawResponse } from 'src/common/decorators/raw-response.decorator';
import { SkipAuth } from 'src/common/decorators/skip-auth.decorator';
import { Sortable } from 'src/common/decorators/sortable.decorator';
import { Sorting, SortingParams } from 'src/common/decorators/sorting.decorator';
import { TeamScope } from 'src/common/decorators/team-scope.decorator';
import { ControllerResponse, PaginatedControllerResponse } from 'src/typings';
import { AreasService, MAX_IMPORT_AREAS } from './areas.service';
import { AreaDto, AreaImageDto } from './dto/area.dto';
import { CreateAreaDto } from './dto/create.area.dto';
import { ImportAreaDto } from './dto/import.area.dto';
import { UpdateAreaDto } from './dto/update.area.dto';
import { CoordinateTypeInterceptor } from './interceptors/coordinate-type.interceptor';
import { CoordinateType } from './util/coordinates';

const COORD_TYPE_DESCRIPTION =
	'The format of the sent area. string: "lng, lat; lng, lat". object: [{lat, lng}] or [{lat, lon}]. stringarray: ["lng, lat"]. array: [["lng", "lat"]]. numberarray: [[lng, lat]]. The reverse variants name the latitude first. Defaults to stringarray, which is also what responses use.';

/** Lets a route take its outline in any of the formats v1 accepted. */
const AcceptsCoordinateType = () =>
	applyDecorators(
		UseInterceptors(CoordinateTypeInterceptor),
		ApiQuery({
			name: 'coordType',
			required: false,
			enum: CoordinateType,
			description: COORD_TYPE_DESCRIPTION,
		}),
	);

/**
 * Every route is registered twice: once bare, and once behind a `:teamId`
 * prefix, so a caller that already carries the team id in its URLs can keep it
 * there. The controller therefore has no prefix of its own, since a Nest
 * controller prefix cannot be made optional.
 *
 * Reading is public, because the areas are what the public map draws. Writing
 * is scoped to the authenticated team, so the prefix there has to name that same
 * team. See TeamScope.
 *
 * Handler order matters: `areas/images` has to be declared before `areas/:id`,
 * or the single-area route would swallow it.
 */
@Controller()
export class AreasController {
	constructor(private readonly areasService: AreasService) {}

	/**
	 * Returns the areas as GeoJSON, for the public map.
	 */
	@Get(['areas.geojson', ':teamId/areas.geojson'])
	@SkipAuth()
	@RawResponse()
	@ApiOperation({
		summary: 'Get Areas as GeoJSON',
		description:
			'Returns the areas of the team in the path, or of every team when no team is given, as a GeoJSON FeatureCollection. Answers raw GeoJSON rather than the standard envelope, so the URL can be handed straight to a map client.',
	})
	@ApiParam({
		name: 'teamId',
		required: false,
		description: 'The ID of the build team, or its slug when the slug query parameter is set.',
	})
	@Filtered({
		fields: [
			{ name: 'finished', required: false, type: Boolean },
			{ name: 'active', required: false, type: Boolean },
			{ name: 'props', required: false, type: Boolean },
			{ name: 'slug', required: false, type: Boolean },
		],
	})
	@ApiResponse({ status: 200, description: 'A GeoJSON FeatureCollection of the matching areas.' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	async findAllGeoJson(
		@Param('teamId') teamId: string | undefined,
		@Filter() filter: FilterParams,
	): ControllerResponse {
		const { props, slug, ...areaFilter }: { props?: boolean; slug?: boolean } = filter.filter;

		return await this.areasService.findAllGeoJson(
			{ ...areaFilter, ...this.teamWhere(teamId, Boolean(slug)) },
			Boolean(props),
		);
	}

	/**
	 * Lists the images attached to the authenticated team's areas.
	 */
	@Get(['areas/images', ':teamId/areas/images'])
	@ApiBearerAuth()
	@Paginated()
	@ApiOperation({
		summary: 'Get Area Images',
		description: "Lists the images attached to the authenticated team's areas, newest first.",
	})
	@ApiParam({ name: 'teamId', required: false, description: 'Must be the authenticated team when given.' })
	@Filtered({ fields: [{ name: 'checked', required: false, type: Boolean }] })
	@ApiPaginatedResponseDto(AreaImageDto, { description: 'Success' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 401, description: 'Unauthorized' })
	async findAllImages(
		@Pagination() pagination: PaginationParams,
		@Filter() filter: FilterParams,
		@TeamScope() buildTeamId: string,
	): PaginatedControllerResponse {
		const { checked }: { checked?: boolean } = filter.filter;

		return await this.areasService.findAllImages(pagination, buildTeamId, checked);
	}

	/**
	 * Returns areas, either of the team named in the path, of the team named in the
	 * filter, or of the currently authenticated team.
	 */
	@Get(['areas', ':teamId/areas'])
	@OptionalAuth()
	@ApiBearerAuth()
	@Paginated()
	@Sortable({
		defaultSortBy: 'createdAt',
		allowedFields: ['name', 'city', 'createdAt', 'size', 'buildings', 'finished', 'active'],
		defaultOrder: 'desc',
	})
	@ApiOperation({
		summary: 'Get Areas',
		description:
			'Returns the areas of the team in the path or in the team filter. Falls back to the authenticated team when neither is given, and to every team when there is no token either.',
	})
	@ApiParam({
		name: 'teamId',
		required: false,
		description: 'The ID of the build team, or its slug when the slug query parameter is set.',
	})
	@Filtered({
		fields: [
			{ name: 'finished', required: false, type: Boolean },
			{ name: 'active', required: false, type: Boolean },
			{ name: 'team', required: false, type: String },
			{ name: 'slug', required: false, type: Boolean },
		],
	})
	@ApiPaginatedResponseDto(AreaDto, { description: 'Success' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	async findAll(
		@Param('teamId') teamId: string | undefined,
		@Pagination() pagination: PaginationParams,
		@Sorting() sorting: SortingParams,
		@Filter() filter: FilterParams,
		@Req() req: Request,
	): PaginatedControllerResponse {
		const { team, slug, ...areaFilter }: { team?: string; slug?: boolean } = filter.filter;

		const teamWhere = (() => {
			if (teamId) return this.teamWhere(teamId, Boolean(slug));
			if (team) return this.teamWhere(team, Boolean(slug));
			if (req.token) return { buildTeamId: req.token.id };
			return {};
		})();

		return await this.areasService.findAll(pagination, { ...areaFilter, ...teamWhere }, sorting.sortBy, sorting.order);
	}

	/**
	 * Returns a single area.
	 */
	@Get(['areas/:id', ':teamId/areas/:id'])
	@SkipAuth()
	@ApiOperation({
		summary: 'Get Area',
		description:
			'Returns the area with the given ID. With external set, the ID is read as the one the area carries in its own team system instead.',
	})
	@ApiParam({ name: 'teamId', required: false, description: 'Ignored; the area ID already identifies the team.' })
	@ApiQuery({ name: 'external', required: false, type: Boolean, description: 'Read the ID as an externalId.' })
	@ApiQuery({ name: 'builders', required: false, type: Boolean, description: 'Embed the builders of the area.' })
	@ApiDefaultResponse(AreaDto, { description: 'Success' })
	@ApiErrorResponse({ status: 404, description: 'Area not found' })
	async findOne(
		@Param('id') id: string,
		@Query('external') external?: string,
		@Query('builders') builders?: string,
	): ControllerResponse {
		return await this.areasService.findOne(id, external === 'true', builders === 'true');
	}

	/**
	 * Creates an area for the currently authenticated team.
	 */
	@Post(['areas', ':teamId/areas'])
	@ApiBearerAuth()
	@AcceptsCoordinateType()
	@ApiOperation({
		summary: 'Create Area',
		description:
			'Creates an area for the currently authenticated team. The building count and the geocoded location are filled in afterwards by the worker, so they are absent from the response.',
	})
	@ApiParam({ name: 'teamId', required: false, description: 'Must be the authenticated team when given.' })
	@ApiDefaultResponse(AreaDto, { status: 201, description: 'Area created successfully.' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 401, description: 'Unauthorized' })
	@ApiErrorResponse({ status: 404, description: 'User not found' })
	@ApiErrorResponse({ status: 409, description: 'externalId already taken' })
	async create(@Body() createAreaDto: CreateAreaDto, @TeamScope() buildTeamId: string): ControllerResponse {
		return await this.areasService.create(createAreaDto, buildTeamId);
	}

	/**
	 * Creates and updates areas of the currently authenticated team in bulk.
	 */
	@Post(['areas/import', ':teamId/areas/import'])
	@ApiBearerAuth()
	@AcceptsCoordinateType()
	@ApiOperation({
		summary: 'Import Areas',
		description: `Creates and updates areas of the currently authenticated team in one request, matched on externalId. Areas of the team that are not part of the payload are left untouched. At most ${MAX_IMPORT_AREAS} areas can be sent at once.`,
	})
	@ApiParam({ name: 'teamId', required: false, description: 'Must be the authenticated team when given.' })
	@ApiBody({ type: [ImportAreaDto] })
	@ApiResponse({ status: 201, description: 'The imported areas, with how many were created and how many updated.' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 401, description: 'Unauthorized' })
	@ApiErrorResponse({ status: 404, description: 'Area not found' })
	async importAreas(
		@Body(new ParseArrayPipe({ items: ImportAreaDto, whitelist: true, forbidNonWhitelisted: true }))
		importAreaDtos: ImportAreaDto[],
		@TeamScope() buildTeamId: string,
	): ControllerResponse {
		return await this.areasService.importMany(importAreaDtos, buildTeamId);
	}

	/**
	 * Updates an area of the currently authenticated team.
	 */
	@Put(['areas/:id', ':teamId/areas/:id'])
	@ApiBearerAuth()
	@AcceptsCoordinateType()
	@ApiOperation({
		summary: 'Update Area',
		description:
			'Updates the area with the given ID if it belongs to the currently authenticated team. With external set, the ID is read as the one the area carries in the team system instead.',
	})
	@ApiParam({ name: 'teamId', required: false, description: 'Must be the authenticated team when given.' })
	@ApiQuery({ name: 'external', required: false, type: Boolean, description: 'Read the ID as an externalId.' })
	@ApiDefaultResponse(AreaDto, { description: 'Success' })
	@ApiErrorResponse({ status: 400, description: 'Bad Request' })
	@ApiErrorResponse({ status: 401, description: 'Unauthorized' })
	@ApiErrorResponse({ status: 404, description: 'Area not found' })
	@ApiErrorResponse({ status: 409, description: 'externalId already taken' })
	async update(
		@Param('id') id: string,
		@Body() updateAreaDto: UpdateAreaDto,
		@TeamScope() buildTeamId: string,
		@Query('external') external?: string,
	): ControllerResponse {
		return await this.areasService.update(id, external === 'true', updateAreaDto, buildTeamId);
	}

	/**
	 * Deletes an area of the currently authenticated team.
	 */
	@Delete(['areas/:id', ':teamId/areas/:id'])
	@ApiBearerAuth()
	@ApiOperation({
		summary: 'Delete Area',
		description:
			'Deletes the area with the given ID if it belongs to the currently authenticated team. With external set, the ID is read as the one the area carries in the team system instead.',
	})
	@ApiParam({ name: 'teamId', required: false, description: 'Must be the authenticated team when given.' })
	@ApiQuery({ name: 'external', required: false, type: Boolean, description: 'Read the ID as an externalId.' })
	@ApiDefaultResponse(AreaDto, { description: 'Area deleted successfully.' })
	@ApiErrorResponse({ status: 401, description: 'Unauthorized' })
	@ApiErrorResponse({ status: 404, description: 'Area not found' })
	async delete(
		@Param('id') id: string,
		@TeamScope() buildTeamId: string,
		@Query('external') external?: string,
	): ControllerResponse {
		return await this.areasService.delete(id, external === 'true', buildTeamId);
	}

	/**
	 * Deletes an image of an area of the currently authenticated team.
	 */
	@Delete(['areas/:id/images/:imageId', ':teamId/areas/:id/images/:imageId'])
	@ApiBearerAuth()
	@ApiOperation({
		summary: 'Delete Area Image',
		description:
			'Removes the image from the area with the given ID if that area belongs to the currently authenticated team. The image itself is deleted with it, unless a showcase still uses it. With external set, the area ID is read as the one the area carries in the team system instead.',
	})
	@ApiParam({ name: 'teamId', required: false, description: 'Must be the authenticated team when given.' })
	@ApiQuery({ name: 'external', required: false, type: Boolean, description: 'Read the area ID as an externalId.' })
	@ApiDefaultResponse(AreaImageDto, { description: 'Image deleted successfully.' })
	@ApiErrorResponse({ status: 401, description: 'Unauthorized' })
	@ApiErrorResponse({ status: 404, description: 'Image not found' })
	async deleteImage(
		@Param('id') id: string,
		@Param('imageId') imageId: string,
		@TeamScope() buildTeamId: string,
		@Query('external') external?: string,
	): ControllerResponse {
		return await this.areasService.deleteImage(id, external === 'true', imageId, buildTeamId);
	}

	/**
	 * Resolves a team named in a path segment or filter into an area where clause.
	 */
	private teamWhere(team: string | undefined, useSlug: boolean) {
		if (!team) {
			return {};
		}

		return useSlug ? { buildTeam: { slug: team } } : { buildTeamId: team };
	}
}
