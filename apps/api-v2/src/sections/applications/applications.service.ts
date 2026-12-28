import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/common/db/prisma.service';
import { FilterParams } from 'src/common/decorators/filter.decorator';
import { PaginationParams } from 'src/common/decorators/pagination.decorator';
import { SortingParams } from 'src/common/decorators/sorting.decorator';
import { BuildTeamWebhookEvent, WorkerJob } from 'src/common/queue/jobs';
import { QueueService } from 'src/common/queue/queue.service';
import { CreateApplicationDto } from './dto/create.application.dto';
import { ApplicationDto } from './dto/application.dto';
import { randomUUID } from 'crypto';
import { ApplicationStatus } from '@repo/db';
import { ReviewApplicationDto } from './dto/review.application.dto';

/** The user columns an application webhook describes the applicant and the reviewer by. */
const WEBHOOK_USER_SELECT = { id: true, discordId: true, username: true, minecraft: true } as const;

/**
 * The relations the worker needs to build the body of an application webhook, the
 * same ones v1 sent. The build team is selected column by column because its row
 * carries the API token and webhook URL.
 */
const WEBHOOK_INCLUDE = {
	ApplicationAnswer: { include: { question: true } },
	buildteam: {
		select: {
			id: true,
			name: true,
			slug: true,
			acceptionMessage: true,
			rejectionMessage: true,
			trialMessage: true,
		},
	},
	user: { select: WEBHOOK_USER_SELECT },
	reviewer: { select: WEBHOOK_USER_SELECT },
} as const;

@Injectable()
export class ApplicationsService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly queue: QueueService,
	) {}

	/**
	 * Finds all applications based on pagination, sorting, and filtering parameters.
	 * @param pagination - Pagination parameters.
	 * @param sortBy - Field to sort by.
	 * @param order - Order of sorting (asc/desc).
	 * @param filter - Filter parameters.
	 * @param buildteamId - ID of the build team to filter applications.
	 * @returns A paginated response containing the applications and metadata.
	 */
	async findAll(
		pagination: PaginationParams,
		sortBy?: SortingParams['sortBy'],
		order?: SortingParams['order'],
		filter?: FilterParams['filter'],
		buildteamId?: string,
	) {
		const sortField = sortBy || 'createdAt';
		const sortOrder = order === 'desc' ? 'desc' : 'asc';

		const take = Math.max(Number(pagination.limit) || 20, 1);
		const skip = Math.max((Number(pagination.page) || 1) - 1, 0) * take;

		const combinedFilter = {
			...filter,
			...(buildteamId ? { buildteamId } : {}),
		};

		const [applications, count] = await Promise.all([
			this.prisma.application.findMany({
				where: combinedFilter,
				orderBy: { [sortField]: sortOrder },
				skip,
				take,
			}),
			this.prisma.application.count({ where: combinedFilter }),
		]);

		return {
			data: applications,
			meta: {
				page: pagination.page,
				perPage: pagination.limit,
				totalItems: count,
				totalPages: Math.ceil(count / pagination.limit),
			},
		};
	}

	/**
	 * Creates a new application.
	 *
	 * Sends no APPLICATION_SEND webhook: that event tells a team about an application
	 * submitted on the website, while this one was created by the team itself.
	 * @param createApplicationDto - Data transfer object for creating an application.
	 * @param buildteamId - ID of the build team to associate with the application.
	 * @returns The created application.
	 */
	async create(createApplicationDto: CreateApplicationDto, buildteamId: string) {
		// TODO inject the userService to check if the user exists
		const userExists = await this.prisma.user.findUnique({
			where: { id: createApplicationDto.userId },
		});

		if (!userExists) {
			throw new BadRequestException('User does not exist');
		}

		const applicationData: ApplicationDto = {
			id: randomUUID(),
			buildteamId,
			userId: createApplicationDto.userId,
			reviewerId: createApplicationDto.reviewerId ?? null,
			status: createApplicationDto.status ?? ApplicationStatus.SEND,
			createdAt: createApplicationDto.createdAt ?? new Date().toISOString(),
			reviewedAt: createApplicationDto.reviewedAt ?? null,
			reason: createApplicationDto.reason ?? null,
			claimId: createApplicationDto.claimId ?? null,
			trial: createApplicationDto.trial ?? false,
		};

		return await this.prisma.application.create({
			data: applicationData,
		});
	}

	/**
	 * Finds an application by its ID, as long as it belongs to the given team.
	 * @param id - The ID of the application to find.
	 * @param buildteamId - ID of the team the application has to belong to.
	 * @returns The application with the specified ID.
	 * @throws NotFoundException if the application does not exist or belongs to another team.
	 */
	async findById(id: string, buildteamId: string) {
		const application = await this.prisma.application.findFirst({
			where: { id, buildteamId },
		});

		if (!application) {
			throw new NotFoundException('Application not found');
		}

		return application;
	}

	/**
	 * Reviews an application by updating its status, reviewer, and other relevant fields,
	 * and sends the reviewed application to the team's webhook.
	 * @param id The ID of the application to review.
	 * @param reviewApplicationDto The data transfer object containing the review details (status, reviewerId, reason, etc.).
	 * @param buildteamId ID of the team the application has to belong to.
	 * @returns The updated application.
	 * @throws NotFoundException if the application does not exist or belongs to another team.
	 */
	async review(id: string, reviewApplicationDto: ReviewApplicationDto, buildteamId: string) {
		// TODO inject the userService to check if the reviewer exists (if reviewerId is provided)
		const reviewerId = reviewApplicationDto.reviewerId ?? null;

		const status = reviewApplicationDto.status ?? ApplicationStatus.REVIEWING;

		const reviewedAt =
			status !== ApplicationStatus.REVIEWING ? (reviewApplicationDto.reviewedAt ?? new Date().toISOString()) : null;

		const data: any = {
			reviewerId,
			status,
			reviewedAt,
			reason: reviewApplicationDto.reason ?? null,
			claimId: reviewApplicationDto.claimId ?? null,
			trial: reviewApplicationDto.trial ?? false,
		};

		const { count } = await this.prisma.application.updateMany({
			where: { id, buildteamId },
			data,
		});

		if (count === 0) {
			throw new NotFoundException('Application not found');
		}

		const reviewed = await this.prisma.application.findUnique({ where: { id }, include: WEBHOOK_INCLUDE });

		if (!reviewed) {
			throw new NotFoundException('Application not found');
		}

		await this.queue.dispatch(WorkerJob.BuildTeamWebhook, {
			type: BuildTeamWebhookEvent.Application,
			data: reviewed,
			destination: [{ id: buildteamId }],
		});

		// The relations were only loaded for the webhook and are not part of the response.
		const { ApplicationAnswer, buildteam, user, reviewer, ...application } = reviewed;

		return application;
	}
}
