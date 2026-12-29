import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from 'src/common/db/prisma.service'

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
	constructor(private readonly prisma: PrismaService) {}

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
}
