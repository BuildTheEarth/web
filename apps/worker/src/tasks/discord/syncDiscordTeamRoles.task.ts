import { Job } from 'bullmq'
import { z } from 'zod'
import { type DiscordTeamRoleKey, modifyDiscordRoles } from '../../lib/discordBot'
import { BaseTask } from '../base.task'

const syncDiscordTeamRolesPayloadSchema = z
	.object({
		discordId: z.string().min(1),
		teamOwner: z.boolean().optional(),
		teamStaff: z.boolean().optional(),
	})
	.refine((data) => data.teamOwner !== undefined || data.teamStaff !== undefined, {
		message: 'At least one of teamOwner or teamStaff must be set',
	})

type SyncDiscordTeamRolesPayload = z.infer<typeof syncDiscordTeamRolesPayloadSchema>

/**
 * Worker task to update the team owner and team staff roles of users on Discord using the Main Bot API.
 * @summary Synchronize Discord Team Roles
 */
export class SyncDiscordTeamRolesTask extends BaseTask<typeof syncDiscordTeamRolesPayloadSchema> {
	readonly name = 'SYNC_DISCORD_TEAM_ROLES'
	readonly schema = syncDiscordTeamRolesPayloadSchema

	async execute(data: SyncDiscordTeamRolesPayload, job: Job) {
		const { discordId, teamOwner, teamStaff } = data

		this.logger.debug(
			`Syncing Discord team roles for user ${discordId}: teamOwner=${teamOwner}, teamStaff=${teamStaff}`,
		)

		const desired: [DiscordTeamRoleKey, boolean | undefined][] = [
			['TEAM_OWNER', teamOwner],
			['BUILD_TEAM_STAFF', teamStaff],
		]
		const toAdd = desired.filter(([, value]) => value === true).map(([key]) => key)
		const toRemove = desired.filter(([, value]) => value === false).map(([key]) => key)

		const failures: string[] = []

		for (const [add, roles] of [
			[true, toAdd],
			[false, toRemove],
		] as const) {
			if (roles.length === 0) continue

			try {
				const result = await modifyDiscordRoles(discordId, add, roles)

				if (result.notFound) {
					this.logger.warn(`Skipped Discord team roles for user ${discordId}: user not found in any guild`)
					return
				}
				for (const failure of result.failed) {
					failures.push(`${add ? 'add' : 'remove'} ${failure.roleKey}: ${failure.error}`)
				}
			} catch (error: any) {
				this.logger.error(`Error syncing Discord team roles for user ${discordId}: ${error.message}`)
				throw error
			}
		}

		if (failures.length > 0) {
			const message = `Could not sync Discord team roles for user ${discordId}: ${failures.join('; ')}`
			this.logger.error(message)
			throw new Error(message)
		}

		this.logger.debug(`Successfully synced Discord team roles for user ${discordId}`)
	}
}
