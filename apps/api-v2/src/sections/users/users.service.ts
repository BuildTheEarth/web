import { Injectable, NotFoundException } from '@nestjs/common'
import { AuthenticatedUser } from 'src/common/decorators/current-user.decorator'
import { PrismaService } from 'src/common/db/prisma.service'
import { KeycloakAdminService } from 'src/common/keycloak/keycloak-admin.service'
import { UpdateUserDto } from './dto/update.user.dto'

/** The columns a user gets to see of their own profile. */
const USER_SELECT = {
	id: true,
	ssoId: true,
	discordId: true,
	username: true,
	minecraft: true,
	avatar: true,
} as const

@Injectable()
export class UsersService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly keycloak: KeycloakAdminService,
	) {}

	/**
	 * Finds the profile of a user.
	 * @param id ID of the user.
	 * @returns The profile.
	 * @throws NotFoundException if the user does not exist.
	 */
	async findOne(id: string) {
		const user = await this.prisma.user.findUnique({ where: { id }, select: USER_SELECT })

		if (!user) {
			throw new NotFoundException('User not found')
		}

		return user
	}

	/**
	 * Changes the username of a user, in Keycloak and in the database.
	 *
	 * Keycloak comes first: it refuses names that are taken, and the dashboard copies
	 * its name over the one in the database at every login.
	 * @param user The user to change.
	 * @param dto The new username.
	 * @returns The updated profile.
	 * @throws ConflictException if the username is taken.
	 * @throws ServiceUnavailableException if Keycloak is not configured or cannot be reached.
	 */
	async update(user: AuthenticatedUser, dto: UpdateUserDto) {
		await this.keycloak.updateUser(user.ssoId, { username: dto.username })

		return await this.prisma.user.update({
			where: { id: user.id },
			data: { username: dto.username },
			select: USER_SELECT,
		})
	}
}
