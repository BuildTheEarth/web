import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@repo/db'
import { PrismaService } from 'src/common/db/prisma.service'
import { FilterParams } from 'src/common/decorators/filter.decorator'
import { PaginationParams } from 'src/common/decorators/pagination.decorator'
import { SortingParams } from 'src/common/decorators/sorting.decorator'
import { WorkerJob } from 'src/common/queue/jobs'
import { QueueService } from 'src/common/queue/queue.service'
import { UploadsService } from 'src/common/uploads/uploads.service'
import { AreaUserRefDto, CreateAreaDto } from './dto/create.area.dto'
import { ImportAreaDto } from './dto/import.area.dto'
import { UpdateAreaDto } from './dto/update.area.dto'
import { areaCenter, areaSize, normaliseArea, toGeoJsonRing } from './util/area'

/** Upper bound for a single bulk import, so one request cannot hold the table. */
export const MAX_IMPORT_AREAS = 100

/** The user columns an area embeds for its owner and builders. */
const USER_SELECT = {
	id: true,
	ssoId: true,
	discordId: true,
	minecraft: true,
	username: true,
	avatar: true,
} as const

/** The image columns an area embeds. */
const IMAGE_SELECT = {
	id: true,
	name: true,
	hash: true,
	width: true,
	height: true,
	createdAt: true,
} as const

/** The build team columns an area embeds, so a listing can be labelled in one request. */
const BUILD_TEAM_SELECT = {
	id: true,
	name: true,
	location: true,
	slug: true,
	icon: true,
	allowBuilderClaim: true,
} as const

/** Prisma's error code for a unique constraint violation. */
const UNIQUE_VIOLATION = 'P2002'

/** What happened to an area, as the staff Discord log words it. */
type AreaChange = 'created' | 'updated' | 'deleted'

@Injectable()
export class AreasService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly queue: QueueService,
		private readonly uploads: UploadsService,
	) {}

	/**
	 * Finds areas based on pagination, sorting and filtering parameters.
	 * @param pagination Pagination parameters.
	 * @param filter Filter parameters, already resolved to a Prisma where clause.
	 * @param sortBy Field to sort by.
	 * @param order Order of sorting (asc/desc).
	 * @returns A paginated response containing the areas and metadata.
	 */
	async findAll(
		pagination: PaginationParams,
		filter: FilterParams['filter'],
		sortBy?: SortingParams['sortBy'],
		order?: SortingParams['order'],
	) {
		const limit = Math.max(Number(pagination.limit) || 20, 1)
		const page = Math.max(Number(pagination.page) || 1, 1)
		const skip = (page - 1) * limit

		const [areas, total] = await Promise.all([
			this.prisma.claim.findMany({
				where: filter,
				orderBy: [{ [sortBy || 'createdAt']: order === 'asc' ? 'asc' : 'desc' }, { id: 'asc' }],
				skip,
				take: limit,
				include: {
					_count: { select: { builders: true, images: true } },
					images: { select: { id: true, name: true, hash: true } },
				},
			}),
			this.prisma.claim.count({ where: filter }),
		])

		return {
			data: areas,
			meta: {
				page,
				perPage: limit,
				totalItems: total,
				totalPages: Math.ceil(total / limit),
			},
		}
	}

	/**
	 * Finds a single area by its ID, or by the ID it carries in its team's own
	 * system.
	 * @param id The area ID, or its externalId when external is set.
	 * @param external Whether id is an externalId rather than an area ID.
	 * @param withBuilders Whether to embed the builders of the area.
	 * @returns The area.
	 * @throws NotFoundException if no such area exists.
	 */
	async findOne(id: string, external: boolean, withBuilders: boolean) {
		const area = await this.prisma.claim.findFirst({
			where: external ? { externalId: id } : { id },
			include: {
				owner: { select: USER_SELECT },
				buildTeam: { select: BUILD_TEAM_SELECT },
				images: { select: IMAGE_SELECT },
				builders: withBuilders ? { select: USER_SELECT, take: 20 } : false,
				_count: { select: { builders: true, images: true } },
			},
		})

		if (!area) {
			throw new NotFoundException('Area not found')
		}

		return area
	}

	/**
	 * Returns the areas as a GeoJSON FeatureCollection, which is what the public
	 * map loads.
	 *
	 * Unpaginated on purpose: a partial map is worse than a slow one, and the
	 * default projection is three columns wide. An area whose stored outline is not a
	 * polygon is left out, so that one bad row does not take the whole map down.
	 * @param filter Filter parameters, already resolved to a Prisma where clause.
	 * @param withProperties Whether to include every area column as feature properties.
	 * @returns A GeoJSON FeatureCollection.
	 */
	async findAllGeoJson(filter: FilterParams['filter'], withProperties: boolean) {
		const areas = await this.prisma.claim.findMany({
			where: filter,
			select: withProperties
				? {
						id: true,
						area: true,
						finished: true,
						active: true,
						name: true,
						city: true,
						osmName: true,
						buildings: true,
						size: true,
						createdAt: true,
						owner: { select: USER_SELECT },
						builders: { select: USER_SELECT },
						buildTeam: { select: { id: true, slug: true, name: true, location: true } },
						images: { select: IMAGE_SELECT },
					}
				: { id: true, area: true, finished: true },
		})

		return {
			type: 'FeatureCollection',
			features: areas.flatMap(({ area, ...properties }) => {
				const ring = toGeoJsonRing(area)

				if (!ring) {
					return []
				}

				return [
					{
						type: 'Feature',
						id: properties.id,
						geometry: { type: 'Polygon', coordinates: [ring] },
						properties,
					},
				]
			}),
		}
	}

	/**
	 * Lists the images attached to the matching areas, newest first.
	 * @param pagination Pagination parameters.
	 * @param area Which areas to list the images of.
	 * @param checked Whether to restrict the result to reviewed or unreviewed images.
	 * @returns A paginated response containing the images and metadata.
	 */
	async findAllImages(pagination: PaginationParams, area: Prisma.ClaimWhereInput, checked?: boolean) {
		const where = {
			Claim: area,
			...(checked === undefined ? {} : { checked }),
		}

		const take = Math.max(Number(pagination.limit) || 20, 1)
		const skip = Math.max((Number(pagination.page) || 1) - 1, 0) * take

		const [images, count] = await Promise.all([
			this.prisma.upload.findMany({
				where,
				orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
				skip,
				take,
				include: { Claim: { select: { id: true, name: true, buildTeamId: true } } },
			}),
			this.prisma.upload.count({ where }),
		])

		return {
			data: images,
			meta: {
				page: pagination.page,
				perPage: pagination.limit,
				totalItems: count,
				totalPages: Math.ceil(count / pagination.limit),
			},
		}
	}

	/**
	 * Creates an area for the given team.
	 *
	 * Only the geometry that can be worked out locally is written here. The
	 * building count and the geocoded location come from OpenStreetMap, so they are
	 * left to the worker rather than made part of the request.
	 * @param dto The area to create.
	 * @param buildTeamId ID of the team the area belongs to.
	 * @returns The created area.
	 * @throws NotFoundException if the named owner or builders do not exist.
	 * @throws ConflictException if another area already uses the externalId.
	 */
	async create(dto: CreateAreaDto, buildTeamId: string) {
		const data = await this.creationDataOf(dto, buildTeamId)
		const area = await this.prisma.claim.create({ data }).catch(this.refuseTakenExternalId)

		await this.announce('created', area, true, dto.buildings !== undefined)

		return area
	}

	/**
	 * Creates several areas at once, each for its own team. Either all of them are
	 * created or none.
	 * @param entries The areas to create, and the team each of them belongs to.
	 * @returns The created areas, in the same order.
	 * @throws NotFoundException if a named owner or builder does not exist.
	 * @throws ConflictException if another area already uses one of the externalIds.
	 */
	async createMany(entries: { dto: CreateAreaDto; buildTeamId: string }[]) {
		const data = await Promise.all(entries.map(({ dto, buildTeamId }) => this.creationDataOf(dto, buildTeamId)))
		const areas = await this.prisma
			.$transaction(data.map((entry) => this.prisma.claim.create({ data: entry })))
			.catch(this.refuseTakenExternalId)

		await Promise.all(
			areas.map((area, index) => this.announce('created', area, true, entries[index].dto.buildings !== undefined)),
		)

		return areas
	}

	/**
	 * Creates and updates areas in bulk, matching on the ID each area carries in
	 * the team's own system. Areas of the team that are not part of the payload are
	 * left untouched.
	 * @param dtos The areas to import.
	 * @param buildTeamId ID of the team the areas belong to.
	 * @returns The imported areas, and how many of them were new.
	 * @throws BadRequestException if more than MAX_IMPORT_AREAS areas are sent at once,
	 * or if the payload names the same externalId twice.
	 * @throws NotFoundException if an externalId already belongs to another team.
	 */
	async importMany(dtos: ImportAreaDto[], buildTeamId: string) {
		if (dtos.length > MAX_IMPORT_AREAS) {
			throw new BadRequestException(`Cannot import more than ${MAX_IMPORT_AREAS} areas at once`)
		}

		const externalIds = dtos.map((dto) => dto.externalId)

		if (new Set(externalIds).size !== externalIds.length) {
			throw new BadRequestException('The same externalId was given more than once')
		}

		const existing = await this.prisma.claim.findMany({
			where: { externalId: { in: externalIds } },
			select: { id: true, externalId: true, buildTeamId: true },
		})

		// A 404 rather than a 403: saying "that one is someone else's" would confirm
		// the ID exists, which is what every other route here avoids doing.
		if (existing.some((area) => area.buildTeamId !== buildTeamId)) {
			throw new NotFoundException('Area not found')
		}

		const existingByExternalId = new Map<string | null, string>(existing.map((area) => [area.externalId, area.id]))

		const resolved = await Promise.all(
			dtos.map(async (dto) => ({
				dto,
				ownerId: await this.resolveUser(dto.owner),
				builderIds: await this.resolveUsers(dto.builders),
			})),
		)

		const areas = await this.prisma.$transaction(
			resolved.map(({ dto, ownerId, builderIds }) => {
				const data = {
					...this.geometryOf(dto.area),
					name: dto.name,
					description: dto.description,
					finished: dto.finished,
					active: dto.active,
					buildings: dto.buildings,
					city: dto.city,
					...(ownerId ? { owner: { connect: { id: ownerId } } } : {}),
				}

				const id = existingByExternalId.get(dto.externalId)

				if (id) {
					return this.prisma.claim.update({
						where: { id },
						data: {
							...data,
							...(builderIds ? { builders: { set: builderIds.map((builderId) => ({ id: builderId })) } } : {}),
						},
					})
				}

				return this.prisma.claim.create({
					data: {
						...data,
						externalId: dto.externalId,
						buildTeam: { connect: { id: buildTeamId } },
						...(builderIds ? { builders: { connect: builderIds.map((builderId) => ({ id: builderId })) } } : {}),
					},
				})
			}),
		)

		await Promise.all(
			areas.map((area, index) =>
				this.announce(
					existingByExternalId.has(area.externalId) ? 'updated' : 'created',
					area,
					true,
					dtos[index].buildings !== undefined,
				),
			),
		)

		return {
			areas,
			created: areas.filter((area) => !existingByExternalId.has(area.externalId)).length,
			updated: areas.filter((area) => existingByExternalId.has(area.externalId)).length,
		}
	}

	/**
	 * Updates an area if it belongs to the given team.
	 * @param id The area ID, or its externalId when external is set.
	 * @param external Whether id is an externalId rather than an area ID.
	 * @param dto The fields to update.
	 * @param buildTeamId ID of the team the area has to belong to.
	 * @returns The updated area.
	 * @throws NotFoundException if the area does not exist or belongs to another team.
	 * @throws ConflictException if another area already uses the externalId.
	 */
	async update(id: string, external: boolean, dto: UpdateAreaDto, buildTeamId: string) {
		const area = await this.prisma.claim.findFirst({
			where: external ? { externalId: id, buildTeamId } : { id, buildTeamId },
			select: { id: true },
		})

		if (!area) {
			throw new NotFoundException('Area not found')
		}

		const [ownerId, builderIds] = await Promise.all([this.resolveUser(dto.owner), this.resolveUsers(dto.builders)])

		const updated = await this.prisma.claim
			.update({
				where: { id: area.id },
				data: {
					...(dto.area ? this.geometryOf(dto.area) : {}),
					name: dto.name,
					description: dto.description,
					finished: dto.finished,
					active: dto.active,
					externalId: dto.externalId,
					buildings: dto.buildings,
					city: dto.city,
					...(ownerId ? { owner: { connect: { id: ownerId } } } : {}),
					...(builderIds ? { builders: { set: builderIds.map((builderId) => ({ id: builderId })) } } : {}),
				},
			})
			.catch(this.refuseTakenExternalId)

		// Only worth re-deriving when the outline moved; the counts and the geocoded
		// name are properties of the outline, not of the rest of the area.
		await this.announce('updated', updated, Boolean(dto.area), dto.buildings !== undefined)

		return updated
	}

	/**
	 * Deletes an area if it belongs to the given team, along with its images when no
	 * showcase uses them.
	 * @param id The area ID, or its externalId when external is set.
	 * @param external Whether id is an externalId rather than an area ID.
	 * @param buildTeamId ID of the team the area has to belong to.
	 * @returns The deleted area.
	 * @throws NotFoundException if the area does not exist or belongs to another team.
	 */
	async delete(id: string, external: boolean, buildTeamId: string) {
		const area = await this.prisma.claim.findFirst({
			where: external ? { externalId: id, buildTeamId } : { id, buildTeamId },
			include: { images: { select: { id: true } } },
		})

		if (!area) {
			throw new NotFoundException('Area not found')
		}

		const { images, ...deleted } = area

		await this.prisma.claim.delete({ where: { id: area.id } })
		await Promise.all(images.map((image) => this.uploads.deleteIfUnreferenced(image.id)))

		await this.announce('deleted', deleted, false)

		return deleted
	}

	/**
	 * Gives an area to another user. The previous owner keeps building on it.
	 * @param id The area ID.
	 * @param ownerId ID of the new owner.
	 * @param previousOwnerId ID of the current owner.
	 * @returns The updated area.
	 */
	async transfer(id: string, ownerId: string, previousOwnerId: string) {
		const area = await this.prisma.claim.update({
			where: { id },
			data: {
				owner: { connect: { id: ownerId } },
				builders: { disconnect: { id: ownerId }, connect: { id: previousOwnerId } },
			},
		})

		await this.announce('updated', area, false)

		return area
	}

	/**
	 * Attaches an image to an area.
	 * @param id The area ID.
	 * @param file The multipart file to store.
	 * @returns The stored image.
	 * @throws BadRequestException if the file is missing, of an unsupported type or unreadable.
	 */
	async addImage(id: string, file?: Express.Multer.File) {
		const { name, hash, width, height, checked, createdAt, ...upload } = await this.uploads.createFromFile(file, id)

		return { id: upload.id, name, hash, width, height, checked, createdAt }
	}

	/**
	 * Removes an image from an area of the given team, and deletes it unless a
	 * showcase still uses it.
	 * @param id The area ID, or its externalId when external is set.
	 * @param external Whether id is an externalId rather than an area ID.
	 * @param imageId ID of the image to remove.
	 * @param buildTeamId ID of the team the area has to belong to.
	 * @returns The removed image.
	 * @throws NotFoundException if the area has no such image or belongs to another team.
	 */
	async deleteImage(id: string, external: boolean, imageId: string, buildTeamId: string) {
		const image = await this.prisma.upload.findFirst({
			where: { id: imageId, Claim: external ? { externalId: id, buildTeamId } : { id, buildTeamId } },
			select: { ...IMAGE_SELECT, checked: true },
		})

		if (!image) {
			throw new NotFoundException('Image not found')
		}

		await this.prisma.upload.update({ where: { id: image.id }, data: { Claim: { disconnect: true } } })
		await this.uploads.deleteIfUnreferenced(image.id)

		return image
	}

	/**
	 * The columns a new area is created with.
	 * @throws NotFoundException if the named owner or builders do not exist.
	 */
	private async creationDataOf(dto: CreateAreaDto, buildTeamId: string): Promise<Prisma.ClaimCreateInput> {
		const [ownerId, builderIds] = await Promise.all([this.resolveUser(dto.owner), this.resolveUsers(dto.builders)])

		return {
			...this.geometryOf(dto.area),
			name: dto.name ?? '',
			description: dto.description,
			finished: dto.finished,
			active: dto.active,
			externalId: dto.externalId,
			buildings: dto.buildings,
			city: dto.city,
			buildTeam: { connect: { id: buildTeamId } },
			...(ownerId ? { owner: { connect: { id: ownerId } } } : {}),
			...(builderIds ? { builders: { connect: builderIds.map((id) => ({ id })) } } : {}),
		}
	}

	/**
	 * Reports a taken externalId, the only unique column of an area, as a conflict
	 * instead of a database error.
	 */
	private refuseTakenExternalId(this: void, error: unknown): never {
		if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION) {
			throw new ConflictException('Another area already uses that externalId')
		}

		throw error
	}

	/**
	 * The geometry that can be derived without leaving the process. The building
	 * count and the geocoded location need OpenStreetMap, so the worker fills those
	 * in afterwards.
	 */
	private geometryOf(outline: string[]) {
		const area = normaliseArea(outline)

		return {
			area,
			size: areaSize(area),
			center: areaCenter(area),
		}
	}

	/**
	 * Tells the outside world that an area changed, without making the request wait
	 * for any of it: the staff Discord log, and — when the outline changed — the
	 * OpenStreetMap sync that fills in the derived columns.
	 *
	 * The team's own webhook is left out on purpose. Every change made here comes
	 * from the team's token, so an event would only echo its own request back, and a
	 * handler that writes what it receives would loop.
	 * @param change What happened to the area.
	 * @param area The area it happened to.
	 * @param syncOsm Whether to queue the OpenStreetMap sync.
	 * @param keepBuildings Whether the caller supplied the building count, so that the
	 * sync must not replace it.
	 */
	private async announce(
		change: AreaChange,
		area: { id: string; name: string; finished: boolean; active: boolean; createdAt: Date },
		syncOsm = true,
		keepBuildings = false,
	) {
		await Promise.all([
			this.queue.dispatch(WorkerJob.SendDiscordLog, this.discordLogFor(change, area)),
			...(syncOsm
				? [
						this.queue.dispatch(WorkerJob.SyncAreaOsm, {
							claimId: area.id,
							...(keepBuildings ? { keepBuildings } : {}),
						}),
					]
				: []),
		])
	}

	/**
	 * The Discord embed the staff log channel gets for an area event, shaped like
	 * the one v1 posted.
	 */
	private discordLogFor(
		change: AreaChange,
		area: { id: string; name: string; finished: boolean; active: boolean; createdAt: Date },
	): Record<string, unknown> {
		return {
			username: 'Areas',
			embeds: [
				{
					title: area.name || area.id,
					url: `${process.env.FRONTEND_URL ?? ''}/map?claim=${area.id}`,
					author: { name: `Area ${change}` },
					fields: [
						{ name: 'Finished', value: area.finished ? '✅' : '❌', inline: true },
						{ name: 'Active', value: area.active ? '✅' : '❌', inline: true },
					],
					timestamp: area.createdAt,
				},
			],
		}
	}

	/**
	 * Resolves the user a caller named by ID, Keycloak ID, Discord ID, Minecraft
	 * name or username.
	 * @returns The user's ID, or undefined when no user was named.
	 * @throws BadRequestException if the reference names no field at all.
	 * @throws NotFoundException if no matching user exists.
	 */
	async resolveUser(ref?: AreaUserRefDto): Promise<string | undefined> {
		if (!ref) {
			return undefined
		}

		const where: Prisma.UserWhereInput = {}

		if (ref.id) where.id = ref.id
		if (ref.ssoId) where.ssoId = ref.ssoId
		if (ref.discordId) where.discordId = ref.discordId
		if (ref.minecraft) where.minecraft = ref.minecraft
		if (ref.username) where.username = ref.username

		if (Object.keys(where).length === 0) {
			throw new BadRequestException('A user has to be named by id, ssoId, discordId, minecraft or username')
		}

		const user = await this.prisma.user.findFirst({ where, select: { id: true } })

		if (!user) {
			throw new NotFoundException('User not found')
		}

		return user.id
	}

	/**
	 * Resolves a list of user references.
	 * @returns The users' IDs, or undefined when no list was given, so that callers
	 * can tell "leave the builders alone" apart from "set them to nothing".
	 */
	async resolveUsers(refs?: AreaUserRefDto[]): Promise<string[] | undefined> {
		if (!refs) {
			return undefined
		}

		return await Promise.all(refs.map(async (ref) => (await this.resolveUser(ref)) as string))
	}
}
