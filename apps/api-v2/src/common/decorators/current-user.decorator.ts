import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common'
import { Request } from 'express'

export interface AuthenticatedUser {
	/** ID of the user in the database. */
	id: string
	/** ID of the user in Keycloak. */
	ssoId: string
}

/**
 * The user a request is made for. Only available on routes with UserAuth.
 */
export const CurrentUser = createParamDecorator((data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
	const { user } = ctx.switchToHttp().getRequest<Request>()

	if (!user) {
		throw new UnauthorizedException()
	}

	return user
})
