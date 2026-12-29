import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@repo/db'
import { PrismaService } from 'src/common/db/prisma.service'
import { BuildTeamWebhookEvent, WorkerJob } from 'src/common/queue/jobs'
import { QueueService } from 'src/common/queue/queue.service'
import { MembersService } from 'src/sections/members/members.service'

/** The permission that lets someone manage every area of a team. */
const EDIT_AREAS_PERMISSION = 'team.claims.edit'

@Injectable()
export class UserTeamsService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly queue: QueueService,
		private readonly members: MembersService,
	) {}

	/**
	 * Finds the teams a user is a member of, created or has permissions in.
	 * @param userId ID of the user.
	 * @returns The teams, with what the user is and may do in each of them.
	 */
	async findAll(userId: string) {
		const teams = await this.prisma.buildTeam.findMany({
			where: {
				OR: [{ members: { some: { id: userId } } }, { creatorId: userId }, { UserPermission: { some: { userId } } }],
			},
			orderBy: { name: 'asc' },
			select: {
				...this.accessSelect(userId),
				name: true,
				slug: true,
				icon: true,
				location: true,
			},
		})

		return teams.map((team) => ({
			id: team.id,
			name: team.name,
			slug: team.slug,
			icon: team.icon,
			location: team.location,
			...this.accessOf(team, userId),
		}))
	}

	/**
	 * Makes sure a user can create areas for a team, by the same rules as the dashboard.
	 * @param userId ID of the user.
	 * @param teamId ID of the team.
	 * @throws NotFoundException if the team does not exist.
	 * @throws ForbiddenException if the user cannot create areas for it.
	 */
	async requireAreaCreation(userId: string, teamId: string) {
		const team = await this.prisma.buildTeam.findUnique({ where: { id: teamId }, select: this.accessSelect(userId) })

		if (!team) {
			throw new NotFoundException('BuildTeam not found')
		}

		if (!this.accessOf(team, userId).canCreateAreas) {
			throw new ForbiddenException('You cannot create areas for this build team')
		}
	}

	/**
	 * Takes a user out of a team, along with the permissions they had there. Their
	 * areas stay with the team and with them.
	 * @param userId ID of the user.
	 * @param teamId ID of the team to leave.
	 * @returns The user, as the team listed them.
	 * @throws NotFoundException if the user is not a member of the team.
	 * @throws ForbiddenException if the user created the team.
	 */
	async leave(userId: string, teamId: string) {
		const team = await this.prisma.buildTeam.findFirst({
			where: { id: teamId, members: { some: { id: userId } } },
			select: { creatorId: true },
		})

		if (!team) {
			throw new NotFoundException('You are not a member of this build team')
		}

		if (team.creatorId === userId) {
			throw new ForbiddenException('You cannot leave a build team you created')
		}

		const member = await this.members.delete(userId, teamId)

		// Unlike a change made with the team token, the team does not know about this one.
		await this.queue.dispatch(WorkerJob.BuildTeamWebhook, {
			type: BuildTeamWebhookEvent.MemberRemove,
			data: {
				id: member.id,
				username: member.username,
				discordId: member.discordId,
				minecraft: member.minecraft,
				avatar: member.avatar,
				buildTeamId: teamId,
			},
			destination: [{ id: teamId }],
		})

		return member
	}

	/** The columns accessOf works with. */
	private accessSelect(userId: string) {
		return {
			id: true,
			creatorId: true,
			allowBuilderClaim: true,
			members: { where: { id: userId }, select: { id: true } },
			UserPermission: { where: { userId }, select: { permissionId: true } },
		} satisfies Prisma.BuildTeamSelect
	}

	private accessOf(
		team: {
			creatorId: string
			allowBuilderClaim: boolean | null
			members: { id: string }[]
			UserPermission: { permissionId: string }[]
		},
		userId: string,
	) {
		const isMember = team.members.length > 0
		const isCreator = team.creatorId === userId
		const permissions = [...new Set(team.UserPermission.map((grant) => grant.permissionId))]

		return {
			isMember,
			isCreator,
			permissions,
			canCreateAreas:
				isCreator || permissions.includes(EDIT_AREAS_PERMISSION) || (isMember && team.allowBuilderClaim === true),
		}
	}
}
