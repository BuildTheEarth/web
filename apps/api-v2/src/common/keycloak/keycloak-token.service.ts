import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { JwksClient, SigningKeyNotFoundError } from 'jwks-rsa'

/** How long a request waits for Keycloak to send its signing keys. */
const JWKS_TIMEOUT_MS = 5000

/** The claims of a Keycloak access token this API relies on. */
export interface KeycloakAccessToken {
	sub: string
	typ: string
	scope?: string
}

/**
 * Checks the access tokens Keycloak gives to apps a user signed in to.
 *
 * The configuration is optional: without it the API still starts and team tokens
 * keep working, but every route for users answers with a 503. A realm without an
 * audience is refused at startup, because tokens meant for other apps would pass.
 */
@Injectable()
export class KeycloakTokenService {
	private readonly logger = new Logger(KeycloakTokenService.name)
	private readonly issuer: string | undefined
	private readonly audience: string | undefined
	private readonly jwks: JwksClient | undefined

	constructor(
		configService: ConfigService,
		private readonly jwtService: JwtService,
	) {
		const url = configService.get<string>('KEYCLOAK_URL')?.replace(/\/+$/, '')
		const realm = configService.get<string>('KEYCLOAK_REALM')
		const audience = configService.get<string>('KEYCLOAK_AUDIENCE')

		if (!url || !realm) {
			this.logger.warn('KEYCLOAK_URL or KEYCLOAK_REALM is not set. Users cannot log in.')
			return
		}

		if (!audience) {
			throw new Error('KEYCLOAK_AUDIENCE has to be set when KEYCLOAK_URL and KEYCLOAK_REALM are')
		}

		this.audience = audience
		this.issuer = `${url}/realms/${realm}`
		this.jwks = new JwksClient({
			jwksUri: `${this.issuer}/protocol/openid-connect/certs`,
			timeout: JWKS_TIMEOUT_MS,
			cache: true,
			rateLimit: true,
		})
	}

	/**
	 * Checks the signature, issuer, audience and expiry of an access token.
	 * @param token The token as sent by the app.
	 * @returns The claims of the token.
	 * @throws UnauthorizedException if the token is not a valid access token for this API.
	 * @throws ServiceUnavailableException if Keycloak is not configured or cannot be reached.
	 */
	async verify(token: string): Promise<KeycloakAccessToken> {
		const publicKey = await this.getPublicKey(token)

		const claims = await this.jwtService
			.verifyAsync<KeycloakAccessToken>(token, {
				secret: publicKey,
				algorithms: ['RS256'],
				issuer: this.issuer,
				audience: this.audience,
			})
			.catch(() => {
				throw new UnauthorizedException()
			})

		// Keycloak signs ID tokens with the same key, but those are meant for the app itself.
		if (claims.typ !== 'Bearer' || !claims.sub) {
			throw new UnauthorizedException()
		}

		return claims
	}

	private async getPublicKey(token: string): Promise<string> {
		if (!this.jwks) {
			throw new ServiceUnavailableException('User login is not configured')
		}

		const decoded = this.jwtService.decode<{ header?: { kid?: unknown } } | null>(token, { complete: true })
		const kid = decoded?.header?.kid

		if (typeof kid !== 'string') {
			throw new UnauthorizedException()
		}

		try {
			return (await this.jwks.getSigningKey(kid)).getPublicKey()
		} catch (error) {
			if (error instanceof SigningKeyNotFoundError) {
				throw new UnauthorizedException()
			}

			this.logger.error(`Failed to load the Keycloak signing keys: ${error instanceof Error ? error.message : error}`)
			throw new ServiceUnavailableException('The login server cannot be reached')
		}
	}
}
