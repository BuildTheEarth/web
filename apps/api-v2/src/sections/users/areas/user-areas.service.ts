import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@repo/db'
import { PrismaService } from 'src/common/db/prisma.service'
import { FilterParams } from 'src/common/decorators/filter.decorator'
import { PaginationParams } from 'src/common/decorators/pagination.decorator'
import { SortingParams } from 'src/common/decorators/sorting.decorator'
import { BuildTeamWebhookEvent, WorkerJob } from 'src/common/queue/jobs'
import { QueueService } from 'src/common/queue/queue.service'
import { AreasService, MAX_IMPORT_AREAS } from 'src/sections/areas/areas.service'
import { AreaUserRefDto } from 'src/sections/areas/dto/create.area.dto'
import { UserTeamsService } from '../teams/user-teams.service'
import { CreateUserAreaDto } from './dto/create.user-area.dto'
import { UpdateUserAreaDto } from './dto/update.user-area.dto'

/**
 * Decides which areas a user can see and change. The work itself is done by
 * AreasService, the same as for a team.
 */
@Injectable()
export class UserAreasService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly queue: QueueService,
		private readonly areas: AreasService,
		private readonly teams: UserTeamsService,
	) {}

	/**
	 * Finds the areas a user owns or builds on.
	 */
	async findAll(
		userId: string,
		pagination: PaginationParams,
		filter: FilterParams['filter'],
		sortBy?: SortingParams['sortBy'],
		order?: SortingParams['order'],
	) {
		return await this.areas.findAll(pagination, { ...filter, ...this.visibleTo(userId) }, sortBy, order)
	}

	/**
	 * Returns the areas a user owns or builds on as a GeoJSON FeatureCollection.
	 */
	async findAllGeoJson(userId: string, filter: FilterParams['filter'], withProperties: boolean) {
		return await this.areas.findAllGeoJson({ ...filter, ...this.visibleTo(userId) }, withProperties)
	}

	/**
	 * Finds an area a user owns or builds on, with its builders.
	 * @throws NotFoundException if the user has no such area.
	 */
	async findOne(userId: string, id: string) {
		const area = await this.prisma.claim.findFirst({
			where: { id, ...this.visibleTo(userId) },
			select: { id: true },
		})

		if (!area) {
			throw new NotFoundException('Area not found')
		}

		return await this.areas.findOne(area.id, false, true)
	}

	/**
	 * Creates an area with the user as its owner.
	 * @throws BadRequestException if the user is named as a builder.
	 * @throws NotFoundException if the team or a builder does not exist.
	 * @throws ForbiddenException if the user cannot create areas for the team.
	 */
	async create(userId: string, { teamId, ...area }: CreateUserAreaDto) {
		await this.teams.requireAreaCreation(userId, teamId)

		const created = await this.areas.create(await this.ownedBy(userId, area), teamId)
		await this.notifyTeam(BuildTeamWebhookEvent.AreaCreate, created)

		return created
	}

	/**
	 * Creates several areas with the user as their owner. Either all of them are
	 * created or none.
	 * @throws BadRequestException if there are too many areas, or the user is named as a builder.
	 * @throws NotFoundException if one of the teams or builders does not exist.
	 * @throws ForbiddenException if the user cannot create areas for one of the teams.
	 */
	async createMany(userId: string, dtos: CreateUserAreaDto[]) {
		if (dtos.length > MAX_IMPORT_AREAS) {
			throw new BadRequestException(`Cannot import more than ${MAX_IMPORT_AREAS} areas at once`)
		}

		const teamIds = [...new Set(dtos.map((dto) => dto.teamId))]
		await Promise.all(teamIds.map((teamId) => this.teams.requireAreaCreation(userId, teamId)))

		const entries = await Promise.all(
			dtos.map(async ({ teamId, ...area }) => ({ dto: await this.ownedBy(userId, area), buildTeamId: teamId })),
		)
		const created = await this.areas.createMany(entries)
		await Promise.all(created.map((area) => this.notifyTeam(BuildTeamWebhookEvent.AreaCreate, area)))

		return created
	}

	/**
	 * Updates an area the user owns.
	 * @throws NotFoundException if the user owns no such area.
	 */
	async update(userId: string, id: string, dto: UpdateUserAreaDto) {
		const { buildTeamId } = await this.requireOwned(userId, id)

		const updated = await this.areas.update(id, false, dto, buildTeamId)
		await this.notifyTeam(BuildTeamWebhookEvent.AreaUpdate, updated)

		return updated
	}

	/**
	 * Deletes an area the user owns, along with its images when no showcase uses them.
	 * @throws NotFoundException if the user owns no such area.
	 */
	async delete(userId: string, id: string) {
		const { buildTeamId } = await this.requireOwned(userId, id)

		const deleted = await this.areas.delete(id, false, buildTeamId)
		await this.notifyTeam(BuildTeamWebhookEvent.AreaDelete, deleted)

		return deleted
	}

	/**
	 * Replaces the builders of an area the user owns.
	 * @returns The area with its new builders.
	 * @throws BadRequestException if the owner is named as a builder.
	 * @throws NotFoundException if the user owns no such area, or a builder does not exist.
	 */
	async setBuilders(userId: string, id: string, refs: AreaUserRefDto[]) {
		const { buildTeamId } = await this.requireOwned(userId, id)
		const builderIds = [...new Set(await this.areas.resolveUsers(refs))]

		if (builderIds.includes(userId)) {
			throw new BadRequestException('The owner of an area cannot be one of its builders')
		}

		await this.areas.update(id, false, { builders: builderIds.map((builderId) => ({ id: builderId })) }, buildTeamId)

		const area = await this.areas.findOne(id, false, true)
		await this.notifyTeam(BuildTeamWebhookEvent.AreaUpdate, area)

		return area
	}

	/**
	 * Gives an area the user owns to another member of its team. The user keeps
	 * building on it.
	 * @throws BadRequestException if the new owner already owns it or is not a member of the team.
	 * @throws NotFoundException if the user owns no such area, or the new owner does not exist.
	 */
	async transfer(userId: string, id: string, ref: AreaUserRefDto) {
		const { buildTeamId } = await this.requireOwned(userId, id)
		const ownerId = (await this.areas.resolveUser(ref)) as string

		if (ownerId === userId) {
			throw new BadRequestException('You already own this area')
		}

		const isMember = await this.prisma.buildTeam.count({
			where: { id: buildTeamId, members: { some: { id: ownerId } } },
		})

		if (!isMember) {
			throw new BadRequestException('The new owner has to be a member of the build team of the area')
		}

		const area = await this.areas.transfer(id, ownerId, userId)
		await this.notifyTeam(BuildTeamWebhookEvent.AreaUpdate, area)

		return area
	}

	/**
	 * Lists the images of the areas a user owns or builds on, newest first.
	 */
	async findAllImages(userId: string, pagination: PaginationParams, checked?: boolean) {
		return await this.areas.findAllImages(pagination, this.visibleTo(userId), checked)
	}

	/**
	 * Attaches an image to an area the user owns.
	 * @throws NotFoundException if the user owns no such area.
	 */
	async addImage(userId: string, id: string, file?: Express.Multer.File) {
		await this.requireOwned(userId, id)

		return await this.areas.addImage(id, file)
	}

	/**
	 * Removes an image from an area the user owns.
	 * @throws NotFoundException if the user owns no such area, or it has no such image.
	 */
	async deleteImage(userId: string, id: string, imageId: string) {
		const { buildTeamId } = await this.requireOwned(userId, id)

		return await this.areas.deleteImage(id, false, imageId, buildTeamId)
	}

	private visibleTo(userId: string): Prisma.ClaimWhereInput {
		return { OR: [{ ownerId: userId }, { builders: { some: { id: userId } } }] }
	}

	/** Like in the dashboard, an area is being built on unless its owner says otherwise. */
	private async ownedBy(userId: string, area: Omit<CreateUserAreaDto, 'teamId'>) {
		return {
			...area,
			active: area.active ?? true,
			owner: { id: userId },
			builders: await this.resolveBuilders(userId, area.builders),
		}
	}

	/**
	 * Finds the users named as builders of an area the user owns.
	 * @returns The builders by their ID, each of them once, or undefined when no list was given.
	 * @throws BadRequestException if the owner is named as a builder.
	 * @throws NotFoundException if a builder does not exist.
	 */
	private async resolveBuilders(userId: string, refs?: AreaUserRefDto[]) {
		const builderIds = await this.areas.resolveUsers(refs)

		if (builderIds?.includes(userId)) {
			throw new BadRequestException('The owner of an area cannot be one of its builders')
		}

		return builderIds && [...new Set(builderIds)].map((id) => ({ id }))
	}

	/**
	 * Finds an area that only its owner may change. An area the user merely builds on
	 * is reported as missing too.
	 */
	private async requireOwned(userId: string, id: string) {
		const area = await this.prisma.claim.findFirst({
			where: { id, ownerId: userId },
			select: { id: true, buildTeamId: true },
		})

		if (!area) {
			throw new NotFoundException('Area not found')
		}

		return area
	}

	/** Unlike a change made with the team token, the team does not know about these. */
	private async notifyTeam(type: BuildTeamWebhookEvent, area: { buildTeamId: string }) {
		await this.queue.dispatch(WorkerJob.BuildTeamWebhook, {
			type,
			data: area,
			destination: [{ id: area.buildTeamId }],
		})
	}
}
