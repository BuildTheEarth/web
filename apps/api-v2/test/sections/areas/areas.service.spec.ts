import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/common/db/prisma.service';
import { WorkerJob } from 'src/common/queue/jobs';
import { QueueService } from 'src/common/queue/queue.service';
import { UploadsService } from 'src/common/uploads/uploads.service';
import { AreasService, MAX_IMPORT_AREAS } from 'src/sections/areas/areas.service';

describe('AreasService', () => {
	let areasService: AreasService;
	let queueService: { dispatch: jest.Mock; dispatchAll: jest.Mock };
	let prismaService: {
		$transaction: jest.Mock;
		claim: {
			findMany: jest.Mock;
			findFirst: jest.Mock;
			count: jest.Mock;
			create: jest.Mock;
			update: jest.Mock;
			delete: jest.Mock;
		};
		upload: { findMany: jest.Mock; count: jest.Mock };
		user: { findFirst: jest.Mock };
	};

	const area = ['0, 0', '0.001, 0', '0.001, 0.001', '0, 0.001'];

	/** What the queue is handed for an area, in the shape announce() reads. */
	const areaRow = (overrides: Record<string, unknown> = {}) => ({
		id: 'area-1',
		name: 'Area',
		finished: false,
		active: true,
		createdAt: new Date('2025-04-19T16:45:18.767Z'),
		...overrides,
	});

	beforeEach(() => {
		prismaService = {
			$transaction: jest.fn(),
			claim: {
				findMany: jest.fn(),
				findFirst: jest.fn(),
				count: jest.fn(),
				create: jest.fn(),
				update: jest.fn(),
				delete: jest.fn(),
			},
			upload: { findMany: jest.fn(), count: jest.fn() },
			user: { findFirst: jest.fn() },
		};
		queueService = { dispatch: jest.fn().mockResolvedValue(true), dispatchAll: jest.fn().mockResolvedValue(0) };

		areasService = new AreasService(prismaService as unknown as PrismaService, queueService as unknown as QueueService, {} as UploadsService);
	});

	describe('findAll', () => {
		it('should paginate, sort and include area counts and images', async () => {
			prismaService.claim.findMany.mockResolvedValue([{ id: 'area-1' }]);
			prismaService.claim.count.mockResolvedValue(3);

			const result = await areasService.findAll({ page: 2, limit: 1 }, { active: true }, 'name', 'asc');

			expect(prismaService.claim.findMany).toHaveBeenCalledWith({
				where: { active: true },
				orderBy: { name: 'asc' },
				skip: 1,
				take: 1,
				include: {
					_count: { select: { builders: true, images: true } },
					images: { select: { id: true, name: true, hash: true } },
				},
			});
			expect(result).toEqual({
				data: [{ id: 'area-1' }],
				meta: { page: 2, perPage: 1, totalItems: 3, totalPages: 3 },
			});
		});

		it('should sort by createdAt descending by default', async () => {
			prismaService.claim.findMany.mockResolvedValue([]);
			prismaService.claim.count.mockResolvedValue(0);

			await areasService.findAll({ page: 1, limit: 20 }, {});

			expect(prismaService.claim.findMany).toHaveBeenCalledWith(
				expect.objectContaining({ orderBy: { createdAt: 'desc' } }),
			);
		});
	});

	describe('findOne', () => {
		it('should look the area up by id and leave the builders out by default', async () => {
			prismaService.claim.findFirst.mockResolvedValue({ id: 'area-1' });

			await areasService.findOne('area-1', false, false);

			expect(prismaService.claim.findFirst).toHaveBeenCalledWith(
				expect.objectContaining({
					where: { id: 'area-1' },
					include: expect.objectContaining({ builders: false }),
				}),
			);
		});

		it('should look the area up by external id when asked to', async () => {
			prismaService.claim.findFirst.mockResolvedValue({ id: 'area-1' });

			await areasService.findOne('team-internal-42', true, true);

			expect(prismaService.claim.findFirst).toHaveBeenCalledWith(
				expect.objectContaining({ where: { externalId: 'team-internal-42' } }),
			);
		});

		it('should throw when the area does not exist', async () => {
			prismaService.claim.findFirst.mockResolvedValue(null);

			await expect(areasService.findOne('area-1', false, false)).rejects.toThrow(NotFoundException);
		});
	});

	describe('findAllGeoJson', () => {
		it('should build a FeatureCollection of closed polygons', async () => {
			prismaService.claim.findMany.mockResolvedValue([{ id: 'area-1', area, finished: true }]);

			const result = (await areasService.findAllGeoJson({ finished: true }, false)) as {
				type: string;
				features: { id: string; geometry: { coordinates: number[][][] }; properties: Record<string, unknown> }[];
			};

			expect(result.type).toBe('FeatureCollection');
			expect(result.features).toHaveLength(1);
			expect(result.features[0].geometry.coordinates[0]).toHaveLength(area.length + 1);
			expect(result.features[0].properties).not.toHaveProperty('area');
			expect(result.features[0].id).toBe('area-1');
		});

		it('should skip areas that have no outline', async () => {
			prismaService.claim.findMany.mockResolvedValue([{ id: 'area-1', area: [], finished: true }]);

			const result = (await areasService.findAllGeoJson({}, false)) as { features: unknown[] };

			expect(result.features).toHaveLength(0);
		});
	});

	describe('findAllImages', () => {
		it('should scope the images to the areas of the given team', async () => {
			prismaService.upload.findMany.mockResolvedValue([{ id: 'upload-1' }]);
			prismaService.upload.count.mockResolvedValue(1);

			await areasService.findAllImages({ page: 1, limit: 20 }, 'team-123', false);

			expect(prismaService.upload.findMany).toHaveBeenCalledWith(
				expect.objectContaining({
					where: { Claim: { buildTeamId: 'team-123' }, checked: false },
					orderBy: { createdAt: 'desc' },
				}),
			);
		});

		it('should not filter on checked when it was not asked for', async () => {
			prismaService.upload.findMany.mockResolvedValue([]);
			prismaService.upload.count.mockResolvedValue(0);

			await areasService.findAllImages({ page: 1, limit: 20 }, 'team-123');

			expect(prismaService.upload.findMany).toHaveBeenCalledWith(
				expect.objectContaining({ where: { Claim: { buildTeamId: 'team-123' } } }),
			);
		});
	});

	describe('create', () => {
		it('should store the geometry it can derive locally', async () => {
			prismaService.claim.create.mockResolvedValue(areaRow());

			await areasService.create({ area, name: 'Area' }, 'team-123');

			expect(prismaService.claim.create).toHaveBeenCalledWith({
				data: expect.objectContaining({
					area,
					center: '0.0005, 0.0005',
					size: expect.any(Number),
					name: 'Area',
					buildTeam: { connect: { id: 'team-123' } },
				}),
			});
		});

		it('should leave the OpenStreetMap columns to the worker', async () => {
			prismaService.claim.create.mockResolvedValue(areaRow());

			await areasService.create({ area }, 'team-123');

			const { data } = prismaService.claim.create.mock.calls[0][0] as { data: Record<string, unknown> };
			expect(data).not.toHaveProperty('osmName');
			expect(queueService.dispatch).toHaveBeenCalledWith(WorkerJob.SyncAreaOsm, { claimId: 'area-1' });
		});

		it('should announce the creation to the team webhook and the Discord log', async () => {
			prismaService.claim.create.mockResolvedValue(areaRow());

			await areasService.create({ area }, 'team-123');

			expect(queueService.dispatch).toHaveBeenCalledWith(
				WorkerJob.BuildTeamWebhook,
				expect.objectContaining({ type: 'CLAIM_CREATE', destination: [{ id: 'team-123' }] }),
			);
			expect(queueService.dispatch).toHaveBeenCalledWith(WorkerJob.SendDiscordLog, expect.any(Object));
		});

		it('should resolve an owner named by Minecraft name', async () => {
			prismaService.user.findFirst.mockResolvedValue({ id: 'user-1' });
			prismaService.claim.create.mockResolvedValue(areaRow());

			await areasService.create({ area, owner: { minecraft: 'Notch' } }, 'team-123');

			expect(prismaService.user.findFirst).toHaveBeenCalledWith({
				where: { minecraft: 'Notch' },
				select: { id: true },
			});
			expect(prismaService.claim.create).toHaveBeenCalledWith({
				data: expect.objectContaining({ owner: { connect: { id: 'user-1' } } }),
			});
		});

		it('should throw when the named owner does not exist', async () => {
			prismaService.user.findFirst.mockResolvedValue(null);

			await expect(areasService.create({ area, owner: { minecraft: 'Nobody' } }, 'team-123')).rejects.toThrow(
				NotFoundException,
			);
			expect(prismaService.claim.create).not.toHaveBeenCalled();
		});

		it('should refuse a user reference that names no field', async () => {
			await expect(areasService.create({ area, owner: {} }, 'team-123')).rejects.toThrow(BadRequestException);
		});

		it('should reject an outline that is not a polygon', async () => {
			await expect(areasService.create({ area: ['0, 0', '1, 1'] }, 'team-123')).rejects.toThrow(BadRequestException);
			expect(prismaService.claim.create).not.toHaveBeenCalled();
		});
	});

	describe('update', () => {
		it('should only update areas of the given team', async () => {
			prismaService.claim.findFirst.mockResolvedValue({ id: 'area-1' });
			prismaService.claim.update.mockResolvedValue(areaRow());

			await areasService.update('area-1', false, { name: 'Updated' }, 'team-123');

			expect(prismaService.claim.findFirst).toHaveBeenCalledWith({
				where: { id: 'area-1', buildTeamId: 'team-123' },
				select: { id: true },
			});
			expect(prismaService.claim.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'area-1' } }));
		});

		it('should match on the external id when asked to', async () => {
			prismaService.claim.findFirst.mockResolvedValue({ id: 'area-1' });
			prismaService.claim.update.mockResolvedValue(areaRow());

			await areasService.update('team-internal-42', true, { name: 'Updated' }, 'team-123');

			expect(prismaService.claim.findFirst).toHaveBeenCalledWith({
				where: { externalId: 'team-internal-42', buildTeamId: 'team-123' },
				select: { id: true },
			});
		});

		it('should not re-run the OpenStreetMap sync when the outline did not change', async () => {
			prismaService.claim.findFirst.mockResolvedValue({ id: 'area-1' });
			prismaService.claim.update.mockResolvedValue(areaRow());

			await areasService.update('area-1', false, { name: 'Updated' }, 'team-123');

			expect(queueService.dispatch).not.toHaveBeenCalledWith(WorkerJob.SyncAreaOsm, expect.anything());
			expect(queueService.dispatch).toHaveBeenCalledWith(
				WorkerJob.BuildTeamWebhook,
				expect.objectContaining({ type: 'CLAIM_UPDATE' }),
			);
		});

		it('should re-run the OpenStreetMap sync when the outline changed', async () => {
			prismaService.claim.findFirst.mockResolvedValue({ id: 'area-1' });
			prismaService.claim.update.mockResolvedValue(areaRow());

			await areasService.update('area-1', false, { area }, 'team-123');

			expect(queueService.dispatch).toHaveBeenCalledWith(WorkerJob.SyncAreaOsm, { claimId: 'area-1' });
			expect(prismaService.claim.update).toHaveBeenCalledWith(
				expect.objectContaining({ data: expect.objectContaining({ center: '0.0005, 0.0005' }) }),
			);
		});

		it('should throw when the area belongs to another team', async () => {
			prismaService.claim.findFirst.mockResolvedValue(null);

			await expect(areasService.update('area-1', false, { name: 'Updated' }, 'team-123')).rejects.toThrow(
				NotFoundException,
			);
			expect(prismaService.claim.update).not.toHaveBeenCalled();
		});
	});

	describe('delete', () => {
		it('should delete the area and announce it without an OpenStreetMap sync', async () => {
			prismaService.claim.findFirst.mockResolvedValue(areaRow());

			const result = await areasService.delete('area-1', false, 'team-123');

			expect(prismaService.claim.delete).toHaveBeenCalledWith({ where: { id: 'area-1' } });
			expect(queueService.dispatch).toHaveBeenCalledWith(
				WorkerJob.BuildTeamWebhook,
				expect.objectContaining({ type: 'CLAIM_DELETE' }),
			);
			expect(queueService.dispatch).not.toHaveBeenCalledWith(WorkerJob.SyncAreaOsm, expect.anything());
			expect(result).toEqual(areaRow());
		});

		it('should throw when the area belongs to another team', async () => {
			prismaService.claim.findFirst.mockResolvedValue(null);

			await expect(areasService.delete('area-1', false, 'team-123')).rejects.toThrow(NotFoundException);
			expect(prismaService.claim.delete).not.toHaveBeenCalled();
		});
	});

	describe('importMany', () => {
		beforeEach(() => {
			prismaService.$transaction.mockImplementation(async (operations: unknown[]) => await Promise.all(operations));
		});

		it('should update areas it already knows and create the rest', async () => {
			prismaService.claim.findMany.mockResolvedValue([{ id: 'area-1', externalId: 'a', buildTeamId: 'team-123' }]);
			prismaService.claim.update.mockResolvedValue(areaRow({ externalId: 'a' }));
			prismaService.claim.create.mockResolvedValue(areaRow({ id: 'area-2', externalId: 'b' }));

			const result = await areasService.importMany(
				[
					{ area, externalId: 'a' },
					{ area, externalId: 'b' },
				],
				'team-123',
			);

			expect(prismaService.claim.findMany).toHaveBeenCalledWith({
				where: { externalId: { in: ['a', 'b'] } },
				select: { id: true, externalId: true, buildTeamId: true },
			});
			expect(prismaService.claim.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'area-1' } }));
			expect(prismaService.claim.create).toHaveBeenCalledWith(
				expect.objectContaining({
					data: expect.objectContaining({ externalId: 'b', buildTeam: { connect: { id: 'team-123' } } }),
				}),
			);
			expect(result.created).toBe(1);
			expect(result.updated).toBe(1);
		});

		it('should queue an OpenStreetMap sync for every imported area', async () => {
			prismaService.claim.findMany.mockResolvedValue([]);
			prismaService.claim.create.mockResolvedValue(areaRow({ externalId: 'a' }));

			await areasService.importMany([{ area, externalId: 'a' }], 'team-123');

			expect(queueService.dispatch).toHaveBeenCalledWith(WorkerJob.SyncAreaOsm, { claimId: 'area-1' });
			expect(queueService.dispatch).toHaveBeenCalledWith(
				WorkerJob.BuildTeamWebhook,
				expect.objectContaining({ type: 'CLAIM_CREATE' }),
			);
		});

		it('should leave areas that are not part of the payload untouched', async () => {
			prismaService.claim.findMany.mockResolvedValue([]);
			prismaService.claim.create.mockResolvedValue(areaRow({ externalId: 'a' }));

			await areasService.importMany([{ area, externalId: 'a' }], 'team-123');

			expect(prismaService.claim.delete).not.toHaveBeenCalled();
		});

		it('should refuse to touch areas of another team without confirming the id exists', async () => {
			prismaService.claim.findMany.mockResolvedValue([{ id: 'area-1', externalId: 'a', buildTeamId: 'other' }]);

			await expect(areasService.importMany([{ area, externalId: 'a' }], 'team-123')).rejects.toThrow(NotFoundException);
			expect(prismaService.$transaction).not.toHaveBeenCalled();
		});

		it('should reject a payload that names the same externalId twice', async () => {
			await expect(
				areasService.importMany(
					[
						{ area, externalId: 'a' },
						{ area, externalId: 'a' },
					],
					'team-123',
				),
			).rejects.toThrow(BadRequestException);
			expect(prismaService.claim.findMany).not.toHaveBeenCalled();
		});

		it('should reject a payload above the import limit before touching the database', async () => {
			const tooMany = Array.from({ length: MAX_IMPORT_AREAS + 1 }, (_, index) => ({
				area,
				externalId: `area-${index}`,
			}));

			await expect(areasService.importMany(tooMany, 'team-123')).rejects.toThrow(BadRequestException);
			expect(prismaService.claim.findMany).not.toHaveBeenCalled();
		});
	});
});
