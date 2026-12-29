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
import { ApplicationStatus, Prisma } from '@repo/db';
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

/** Where reviewers open an application when DASHBOARD_URL is not set. */
const DEFAULT_DASHBOARD_URL = 'https://my.buildtheearth.net';

/** The permission of the team members who get a message about new applications. */
const NOTIFY_PERMISSION = 'team.application.notify';

type ReviewedApplication = Prisma.ApplicationGetPayload<{ include: typeof WEBHOOK_INCLUDE }>;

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
				orderBy: [{ [sortField]: sortOrder }, { id: 'asc' }],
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
	 * @throws BadRequestException if the user or the reviewer does not exist.
	 */
	async create(createApplicationDto: CreateApplicationDto, buildteamId: string) {
		await Promise.all([
			this.requireUser(createApplicationDto.userId, 'User does not exist'),
			this.requireUser(createApplicationDto.reviewerId, 'Reviewer does not exist'),
		]);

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
	 * Submits an application on behalf of its applicant, and tells the team about it.
	 * @param application - The applicant, the team and the answers. Accepted right away when accepted is set.
	 * @returns The created application.
	 */
	async submit(application: {
		userId: string;
		buildteamId: string;
		trial?: boolean;
		accepted?: boolean;
		answers?: { questionId: string; answer: string }[];
	}) {
		const { userId, buildteamId, trial = false, accepted = false, answers = [] } = application;

		const submitted = await this.prisma.application.create({
			data: {
				userId,
				buildteamId,
				trial,
				status: accepted ? ApplicationStatus.ACCEPTED : ApplicationStatus.SEND,
				reviewedAt: accepted ? new Date() : null,
				ApplicationAnswer: { create: answers },
			},
			include: WEBHOOK_INCLUDE,
		});

		if (accepted) {
			await this.applyDecision(submitted);
		} else {
			await Promise.all([
				this.queue.dispatch(WorkerJob.BuildTeamWebhook, {
					type: BuildTeamWebhookEvent.ApplicationSend,
					data: submitted,
					destination: [{ id: buildteamId }],
				}),
				this.messageReviewers(submitted),
			]);
		}

		return submitted;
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
	 * and sends the reviewed application to the team's webhook. Apart from the status, which
	 * falls back to REVIEWING, fields that are left out keep their value.
	 * @param id The ID of the application to review.
	 * @param reviewApplicationDto The data transfer object containing the review details (status, reviewerId, reason, etc.).
	 * @param buildteamId ID of the team the application has to belong to.
	 * @returns The updated application.
	 * @throws BadRequestException if the reviewer does not exist.
	 * @throws NotFoundException if the application does not exist or belongs to another team.
	 */
	async review(id: string, reviewApplicationDto: ReviewApplicationDto, buildteamId: string) {
		const reviewerId = reviewApplicationDto.reviewerId ?? null;
		await this.requireUser(reviewerId, 'Reviewer does not exist');

		const previous = await this.prisma.application.findFirst({
			where: { id, buildteamId },
			select: { status: true },
		});

		const status = reviewApplicationDto.status ?? ApplicationStatus.REVIEWING;

		const isPending = status === ApplicationStatus.REVIEWING || status === ApplicationStatus.SEND;
		const reviewedAt = isPending ? null : (reviewApplicationDto.reviewedAt ?? new Date().toISOString());

		// Prisma skips undefined, so a field the caller left out keeps its value and only
		// an explicit null clears it.
		const data = {
			reviewerId: reviewApplicationDto.reviewerId,
			status,
			reviewedAt,
			reason: reviewApplicationDto.reason,
			claimId: reviewApplicationDto.claimId,
			trial: reviewApplicationDto.trial ?? undefined,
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

		// Correcting the reason of a decision must not send the applicant another message.
		if (previous?.status !== reviewed.status) {
			await this.applyDecision(reviewed);
		}

		// The relations were only loaded for the webhook and are not part of the response.
		const { ApplicationAnswer, buildteam, user, reviewer, ...application } = reviewed;

		return application;
	}

	/**
	 * Carries out what a new status means for the applicant: their membership, their
	 * Discord role and the team's message to them. A trial builder is only messaged, the
	 * same as in v1 and the dashboard.
	 * @param application The reviewed application.
	 */
	private async applyDecision(application: ReviewedApplication) {
		const { status, user, buildteam } = application;

		if (status === ApplicationStatus.ACCEPTED) {
			await this.prisma.user.update({
				where: { id: user.id },
				data: { joinedBuildTeams: { connect: { id: buildteam.id } } },
			});
			await Promise.all([
				this.messageApplicant(application, buildteam.acceptionMessage),
				this.syncBuilderRole(user.discordId, true),
				this.revalidateTeam(buildteam.slug),
			]);
		} else if (status === ApplicationStatus.TRIAL) {
			await this.messageApplicant(application, buildteam.trialMessage);
		} else if (status === ApplicationStatus.DECLINED) {
			const { _count: remaining } = await this.prisma.user.update({
				where: { id: user.id },
				data: { joinedBuildTeams: { disconnect: { id: buildteam.id } } },
				select: { _count: { select: { joinedBuildTeams: true } } },
			});
			await Promise.all([
				this.messageApplicant(application, buildteam.rejectionMessage),
				this.revalidateTeam(buildteam.slug),
				...(remaining.joinedBuildTeams === 0 ? [this.syncBuilderRole(user.discordId, false)] : []),
			]);
		}
	}

	/**
	 * Sends the applicant the message their team configured for a decision. Nothing is
	 * sent when the team left the message empty or the applicant has no Discord account.
	 */
	private async messageApplicant(application: ReviewedApplication, template: string) {
		const { user, buildteam } = application;

		if (!user.discordId || !template.trim()) {
			return;
		}

		const formatDate = (date: Date | null) => (date ? new Date(date).toLocaleDateString('en-GB') : '');
		const values: Record<string, string> = {
			user: `<@${user.discordId}>`,
			team: buildteam.name,
			url: `${process.env.FRONTEND_URL ?? ''}/teams/${buildteam.slug}`,
			reason: application.reason ?? '',
			reviewedAt: formatDate(application.reviewedAt),
			createdAt: formatDate(application.createdAt),
			id: application.id.split('-')[0],
		};
		const content = template.replace(/\{(\w+)\}/g, (placeholder, key: string) => values[key] ?? placeholder);

		await this.queue.dispatch(WorkerJob.SendDiscordDm, { discordIds: [user.discordId], content });
	}

	/** Tells the reviewers of a team who asked for it about a new application. */
	private async messageReviewers({ id, buildteam }: ReviewedApplication) {
		const reviewers = await this.prisma.userPermission.findMany({
			where: { permissionId: NOTIFY_PERMISSION, buildTeamId: buildteam.id, user: { discordId: { not: null } } },
			select: { user: { select: { discordId: true } } },
		});

		if (reviewers.length === 0) {
			return;
		}

		const url = `${process.env.DASHBOARD_URL || DEFAULT_DASHBOARD_URL}/team/${buildteam.slug}/applications/${id}`;

		await this.queue.dispatch(WorkerJob.SendDiscordDm, {
			discordIds: reviewers.map((reviewer) => reviewer.user.discordId as string),
			content: {
				title: `New Application for ${buildteam.name}`,
				body: `A new application has been submitted for the Build Team \`${buildteam.name}\`.\n\n[Review Application](${url})`,
				emoji: 'INFORMATION',
			},
		});
	}

	/** Gives or takes the builder role on Discord, for an applicant with a linked account. */
	private async syncBuilderRole(discordId: string | null, isBuilder: boolean) {
		if (discordId) {
			await this.queue.dispatch(WorkerJob.SyncDiscordRoles, { discordId, isBuilder });
		}
	}

	/** Asks the frontend to render the team's page again, which shows its members. */
	private async revalidateTeam(slug: string) {
		await this.queue.dispatch(WorkerJob.RevalidateWebsite, { paths: [`/teams/${slug}`] });
	}

	/**
	 * Makes sure a user named in a request body exists, so that a bad ID is reported
	 * to the caller instead of failing on the foreign key.
	 * @param id ID of the user, or nothing when the caller did not name one.
	 * @param message Message of the exception.
	 * @throws BadRequestException if no such user exists.
	 */
	private async requireUser(id: string | null | undefined, message: string) {
		if (!id) {
			return;
		}

		const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true } });

		if (!user) {
			throw new BadRequestException(message);
		}
	}
}
