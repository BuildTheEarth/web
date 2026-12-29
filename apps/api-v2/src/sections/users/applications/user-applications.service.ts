import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common'
import { ApplicationQuestionType, ApplicationStatus } from '@repo/db'
import { PrismaService } from 'src/common/db/prisma.service'
import { AuthenticatedUser } from 'src/common/decorators/current-user.decorator'
import { FilterParams } from 'src/common/decorators/filter.decorator'
import { PaginationParams } from 'src/common/decorators/pagination.decorator'
import { SortingParams } from 'src/common/decorators/sorting.decorator'
import { DiscordService } from 'src/common/discord/discord.service'
import { KeycloakAdminService } from 'src/common/keycloak/keycloak-admin.service'
import { ApplicationsService } from 'src/sections/applications/applications.service'
import { AnswerDto, CreateUserApplicationDto } from './dto/create.user-application.dto'
import { validateAnswer } from './util/validate-answer'

/** What an applicant gets to see of an application, which leaves out who reviewed it. */
const APPLICATION_SELECT = {
	id: true,
	buildteamId: true,
	userId: true,
	status: true,
	createdAt: true,
	reviewedAt: true,
	reason: true,
	claimId: true,
	trial: true,
	buildteam: { select: { id: true, name: true, slug: true, icon: true } },
} as const

interface TeamQuestion {
	id: string
	title: string
	type: ApplicationQuestionType
	required: boolean
	additionalData: unknown
}

@Injectable()
export class UserApplicationsService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly applications: ApplicationsService,
		private readonly keycloak: KeycloakAdminService,
		private readonly discord: DiscordService,
	) {}

	/**
	 * Finds the applications a user submitted.
	 */
	async findAll(
		userId: string,
		pagination: PaginationParams,
		filter: FilterParams['filter'],
		sortBy?: SortingParams['sortBy'],
		order?: SortingParams['order'],
	) {
		const { page, limit } = pagination
		const where = { ...filter, userId }

		const [applications, count] = await Promise.all([
			this.prisma.application.findMany({
				where,
				orderBy: [{ [sortBy || 'createdAt']: order === 'asc' ? 'asc' : 'desc' }, { id: 'asc' }],
				skip: (page - 1) * limit,
				take: limit,
				select: APPLICATION_SELECT,
			}),
			this.prisma.application.count({ where }),
		])

		return {
			data: applications,
			meta: { page, perPage: limit, totalItems: count, totalPages: Math.ceil(count / limit) },
		}
	}

	/**
	 * Finds an application a user submitted, with their answers.
	 * @throws NotFoundException if the user submitted no such application.
	 */
	async findOne(userId: string, id: string) {
		const application = await this.prisma.application.findFirst({
			where: { id, userId },
			select: {
				...APPLICATION_SELECT,
				ApplicationAnswer: {
					select: { answer: true, question: { select: { id: true, title: true, type: true } } },
					orderBy: { question: { sort: 'asc' } },
				},
			},
		})

		if (!application) {
			throw new NotFoundException('Application not found')
		}

		return application
	}

	/**
	 * Applies to a team, by the same rules as the dashboard.
	 * @param user The applicant.
	 * @param dto The team to apply to, and the answers to its questions.
	 * @returns The application. Already accepted if the team accepts everyone.
	 * @throws BadRequestException if the answers are not valid, or the team has no trials.
	 * @throws ForbiddenException if the user is not on the BuildTheEarth Discord server.
	 * @throws NotFoundException if the team does not exist.
	 * @throws ConflictException if the team takes no applications, or the user already applied.
	 */
	async create(user: AuthenticatedUser, { teamId, trial = false, answers = [] }: CreateUserApplicationDto) {
		const team = await this.prisma.buildTeam.findUnique({
			where: { id: teamId },
			select: {
				allowApplications: true,
				allowTrial: true,
				instantAccept: true,
				applicationQuestions: {
					where: { trial, sort: { gte: 0 }, type: { not: ApplicationQuestionType.TEXT } },
					orderBy: { sort: 'asc' },
				},
			},
		})

		if (!team) {
			throw new NotFoundException('BuildTeam not found')
		}

		if (!team.allowApplications) {
			throw new ConflictException('This build team is not accepting applications at the moment')
		}

		if (trial && !team.allowTrial) {
			throw new BadRequestException('This build team does not accept trial applications')
		}

		await this.requireNoOpenApplication(user.id, teamId)
		await this.requireDiscord(user)

		if (team.instantAccept) {
			const { id } = await this.applications.submit({ userId: user.id, buildteamId: teamId, accepted: true })

			return await this.findOne(user.id, id)
		}

		const validAnswers = this.validateAnswers(team.applicationQuestions, answers)
		const minecraft = team.applicationQuestions.find(
			(question) => question.type === ApplicationQuestionType.MINECRAFT && validAnswers.has(question.id),
		)

		if (minecraft) {
			await this.syncMinecraftName(user, validAnswers.get(minecraft.id) as string)
		}

		const { id } = await this.applications.submit({
			userId: user.id,
			buildteamId: teamId,
			trial,
			answers: [...validAnswers].map(([questionId, answer]) => ({ questionId, answer })),
		})

		return await this.findOne(user.id, id)
	}

	private async requireNoOpenApplication(userId: string, buildteamId: string) {
		const previous = await this.prisma.application.findMany({
			where: { userId, buildteamId },
			orderBy: { createdAt: 'desc' },
			select: { status: true },
		})

		if (previous[0]?.status === ApplicationStatus.ACCEPTED) {
			throw new ConflictException('This build team has already accepted you')
		}

		const pending: ApplicationStatus[] = [ApplicationStatus.SEND, ApplicationStatus.REVIEWING]

		if (previous.some(({ status }) => pending.includes(status))) {
			throw new ConflictException('You already have a pending application to this build team')
		}
	}

	/**
	 * Makes sure the team can reach the applicant on Discord. An account that was only
	 * linked in Keycloak so far is saved to the profile.
	 */
	private async requireDiscord(user: AuthenticatedUser) {
		const profile = await this.prisma.user.findUnique({ where: { id: user.id }, select: { discordId: true } })
		let discordId = profile?.discordId

		if (!discordId) {
			const { federatedIdentities } = await this.keycloak.findUser(user.ssoId)
			discordId = federatedIdentities?.find((identity) => identity.identityProvider === 'discord')?.userId

			if (!discordId) {
				throw new ForbiddenException('Connect your Discord account in the dashboard before applying to a build team')
			}

			await this.prisma.user.update({ where: { id: user.id }, data: { discordId } })
		}

		if (!(await this.discord.isOnServer(discordId))) {
			throw new ForbiddenException('Join the BuildTheEarth Discord server before applying to a build team')
		}
	}

	/**
	 * Checks the answers against the questions of the team.
	 * @returns The answers that are not empty, by the ID of their question.
	 */
	private validateAnswers(questions: TeamQuestion[], answers: AnswerDto[]) {
		const given = new Map(answers.map(({ questionId, answer }) => [questionId, answer.trim()]))

		if (given.size !== answers.length) {
			throw new BadRequestException('The same question was answered more than once')
		}

		const unknown = [...given.keys()].filter((id) => !questions.some((question) => question.id === id))

		if (unknown.length > 0) {
			throw new BadRequestException(`Not a question of this application: ${unknown.join(', ')}`)
		}

		const errors = questions.flatMap((question) => {
			const error = validateAnswer(question, given.get(question.id) ?? '')

			return error ? [`${question.title}: ${error}`] : []
		})

		if (errors.length > 0) {
			throw new BadRequestException(errors)
		}

		const filled = new Map([...given].filter(([, answer]) => answer !== ''))

		if (questions.length > 0 && filled.size === 0) {
			throw new BadRequestException('Answer at least one of the questions')
		}

		return filled
	}

	/**
	 * Keeps the Minecraft name of the profile the same as the one in an application. A
	 * verified name cannot be replaced this way, so the answer has to match it.
	 */
	private async syncMinecraftName(user: AuthenticatedUser, name: string) {
		const { attributes } = await this.keycloak.findUser(user.ssoId)
		const current = attributes?.minecraft?.[0]

		if (current && attributes?.minecraftVerified?.[0] === 'true') {
			if (current.toLowerCase() !== name.toLowerCase()) {
				throw new BadRequestException(`The Minecraft name does not match your verified account (${current})`)
			}

			return
		}

		if (current !== name) {
			await this.keycloak.updateUser(user.ssoId, {
				attributes: { minecraft: [name], minecraftVerified: ['false'] },
			})
			await this.prisma.user.update({ where: { id: user.id }, data: { minecraft: name } })
		}
	}
}
