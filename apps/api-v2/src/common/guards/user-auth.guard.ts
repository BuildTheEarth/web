import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { Request } from 'express'
import { PrismaService } from '../db/prisma.service'
import { KeycloakTokenService } from '../keycloak/keycloak-token.service'

export const USER_SCOPES_KEY = 'userScopes'

/**
 * What an app may do for a user. The names match the client scopes in Keycloak,
 * which need "Include in token scope" turned on.
 */
export type UserScope =
	| 'profile:read'
	| 'profile:write'
	| 'teams:read'
	| 'teams:write'
	| 'areas:read'
	| 'areas:write'
	| 'applications:read'
	| 'applications:write'

/**
 * Lets a request through when it carries a Keycloak access token of a known user,
 * and the app it was issued to has the scopes the route asks for.
 *
 * Applied by the UserAuth decorator. Team tokens are signed with a different key,
 * so they are refused here, and AuthGuard refuses user tokens the same way.
 */
@Injectable()
export class UserAuthGuard implements CanActivate {
	constructor(
		private readonly keycloak: KeycloakTokenService,
		private readonly prisma: PrismaService,
		private readonly reflector: Reflector,
	) {}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const request = context.switchToHttp().getRequest<Request>()
		const [type, token] = request.headers.authorization?.split(' ') ?? []

		if (type !== 'Bearer' || !token) {
			throw new UnauthorizedException()
		}

		const claims = await this.keycloak.verify(token)
		const granted = claims.scope?.split(' ') ?? []
		const required = this.reflector.get<UserScope[]>(USER_SCOPES_KEY, context.getHandler())
		const missing = required.filter((scope) => !granted.includes(scope))

		if (missing.length > 0) {
			throw new ForbiddenException(`This app is missing the scope ${missing.join(', ')}`)
		}

		const user = await this.prisma.user.findUnique({
			where: { ssoId: claims.sub },
			select: { id: true, ssoId: true },
		})

		if (!user) {
			throw new ForbiddenException(
				'You do not have a BuildTheEarth profile yet. Sign in to the dashboard once to create it.',
			)
		}

		request.user = user

		return true
	}
}
