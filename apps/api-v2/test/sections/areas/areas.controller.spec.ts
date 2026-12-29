import { Test, TestingModule } from '@nestjs/testing';
import { Request } from 'express';
import { AreasController } from 'src/sections/areas/areas.controller';
import { AreasService } from 'src/sections/areas/areas.service';

describe('AreasController', () => {
	let areasController: AreasController;
	let areasService: {
		findAll: jest.Mock;
		findOne: jest.Mock;
		findAllGeoJson: jest.Mock;
		findAllImages: jest.Mock;
		create: jest.Mock;
		importMany: jest.Mock;
		update: jest.Mock;
		delete: jest.Mock;
	};

	const pagination = { page: 1, limit: 20 };
	const sorting = { sortBy: 'createdAt', order: 'desc' };

	beforeEach(async () => {
		areasService = {
			findAll: jest.fn(),
			findOne: jest.fn(),
			findAllGeoJson: jest.fn(),
			findAllImages: jest.fn(),
			create: jest.fn(),
			importMany: jest.fn(),
			update: jest.fn(),
			delete: jest.fn(),
		};

		const module: TestingModule = await Test.createTestingModule({
			controllers: [AreasController],
			providers: [{ provide: AreasService, useValue: areasService }],
		}).compile();

		areasController = module.get<AreasController>(AreasController);
	});

	describe('findAll', () => {
		beforeEach(() => {
			areasService.findAll.mockResolvedValue({
				data: [],
				meta: { page: 1, perPage: 20, totalItems: 0, totalPages: 0 },
			});
		});

		it('should default to the authenticated team when no team is given', async () => {
			const req = { token: { id: 'team-123' } } as Request;

			await areasController.findAll(
				undefined,
				pagination as never,
				sorting as never,
				{ filter: { active: true } } as never,
				req,
			);

			expect(areasService.findAll).toHaveBeenCalledWith(
				pagination,
				{ active: true, buildTeamId: 'team-123' },
				'createdAt',
				'desc',
			);
		});

		it('should prefer the team in the path over the authenticated team', async () => {
			const req = { token: { id: 'team-123' } } as Request;

			await areasController.findAll('team-999', pagination as never, sorting as never, { filter: {} } as never, req);

			expect(areasService.findAll).toHaveBeenCalledWith(pagination, { buildTeamId: 'team-999' }, 'createdAt', 'desc');
		});

		it('should filter by explicit build team id', async () => {
			await areasController.findAll(
				undefined,
				pagination as never,
				sorting as never,
				{ filter: { team: 'team-456', active: false } } as never,
				{} as Request,
			);

			expect(areasService.findAll).toHaveBeenCalledWith(
				pagination,
				{ active: false, buildTeamId: 'team-456' },
				'createdAt',
				'desc',
			);
		});

		it('should filter by team slug when requested', async () => {
			await areasController.findAll(
				undefined,
				pagination as never,
				sorting as never,
				{ filter: { team: 'build-the-earth', slug: true } } as never,
				{} as Request,
			);

			expect(areasService.findAll).toHaveBeenCalledWith(
				pagination,
				{ buildTeam: { slug: 'build-the-earth' } },
				'createdAt',
				'desc',
			);
		});

		it('should list every team when there is no team and no token', async () => {
			await areasController.findAll(
				undefined,
				pagination as never,
				sorting as never,
				{ filter: {} } as never,
				{} as Request,
			);

			expect(areasService.findAll).toHaveBeenCalledWith(pagination, {}, 'createdAt', 'desc');
		});
	});

	describe('findAllGeoJson', () => {
		it('should scope to the team in the path and forward the props flag', async () => {
			areasService.findAllGeoJson.mockResolvedValue({ type: 'FeatureCollection', features: [] });

			await areasController.findAllGeoJson('team-123', {
				filter: { props: true, finished: true },
			} as never);

			expect(areasService.findAllGeoJson).toHaveBeenCalledWith({ finished: true, buildTeamId: 'team-123' }, true);
		});

		it('should resolve the team by slug when requested', async () => {
			areasService.findAllGeoJson.mockResolvedValue({ type: 'FeatureCollection', features: [] });

			await areasController.findAllGeoJson('my-team', { filter: { slug: true } } as never);

			expect(areasService.findAllGeoJson).toHaveBeenCalledWith({ buildTeam: { slug: 'my-team' } }, false);
		});
	});

	describe('findAllImages', () => {
		it('should scope the images to the authenticated team', async () => {
			areasService.findAllImages.mockResolvedValue({ data: [], meta: {} });

			await areasController.findAllImages(pagination as never, { filter: { checked: false } } as never, 'team-123');

			expect(areasService.findAllImages).toHaveBeenCalledWith(pagination, { buildTeamId: 'team-123' }, false);
		});
	});

	describe('findOne', () => {
		it('should look the area up by id by default', async () => {
			areasService.findOne.mockResolvedValue({ id: 'area-1' });

			const result = await areasController.findOne('area-1');

			expect(areasService.findOne).toHaveBeenCalledWith('area-1', false, false);
			expect(result).toEqual({ id: 'area-1' });
		});

		it('should look the area up by external id when asked to', async () => {
			areasService.findOne.mockResolvedValue({ id: 'area-1' });

			await areasController.findOne('team-internal-42', 'true', 'true');

			expect(areasService.findOne).toHaveBeenCalledWith('team-internal-42', true, true);
		});
	});

	describe('create', () => {
		it('should create the area for the authenticated team', async () => {
			areasService.create.mockResolvedValue({ id: 'area-1' });

			const dto = { area: ['0, 0', '1, 0', '1, 1'] };
			const result = await areasController.create(dto, 'team-123');

			expect(areasService.create).toHaveBeenCalledWith(dto, 'team-123');
			expect(result).toEqual({ id: 'area-1' });
		});
	});

	describe('importAreas', () => {
		it('should import the areas for the authenticated team', async () => {
			areasService.importMany.mockResolvedValue({ areas: [], created: 0, updated: 0 });

			const dtos = [{ area: ['0, 0', '1, 0', '1, 1'], externalId: 'a' }];
			await areasController.importAreas(dtos, 'team-123');

			expect(areasService.importMany).toHaveBeenCalledWith(dtos, 'team-123');
		});
	});

	describe('update', () => {
		it('should update the area for the authenticated team', async () => {
			areasService.update.mockResolvedValue({ id: 'area-1' });

			await areasController.update('area-1', { name: 'Updated' }, 'team-123');

			expect(areasService.update).toHaveBeenCalledWith('area-1', false, { name: 'Updated' }, 'team-123');
		});

		it('should update by external id when asked to', async () => {
			areasService.update.mockResolvedValue({ id: 'area-1' });

			await areasController.update('team-internal-42', { name: 'Updated' }, 'team-123', 'true');

			expect(areasService.update).toHaveBeenCalledWith('team-internal-42', true, { name: 'Updated' }, 'team-123');
		});
	});

	describe('delete', () => {
		it('should delete the area for the authenticated team', async () => {
			areasService.delete.mockResolvedValue({ id: 'area-1' });

			await areasController.delete('area-1', 'team-123');

			expect(areasService.delete).toHaveBeenCalledWith('area-1', false, 'team-123');
		});

		it('should delete by external id when asked to', async () => {
			areasService.delete.mockResolvedValue({ id: 'area-1' });

			await areasController.delete('team-internal-42', 'team-123', 'true');

			expect(areasService.delete).toHaveBeenCalledWith('team-internal-42', true, 'team-123');
		});
	});
});
