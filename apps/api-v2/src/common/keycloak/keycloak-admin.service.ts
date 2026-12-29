import { ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

/** How long a request waits for Keycloak. */
const REQUEST_TIMEOUT_MS = 5000

/** How long before it expires an access token is replaced. */
const EXPIRY_MARGIN_MS = 10_000

/**
 * A user as Keycloak returns it. Only the fields this API reads are listed, the
 * others are sent back unchanged when a user is updated.
 */
export interface KeycloakUser {
	id: string
	username: string
	attributes?: Record<string, string[]>
	federatedIdentities?: { identityProvider: string; userId: string }[]
}

/**
 * Reads and changes users in Keycloak, which owns their username.
 *
 * Uses the service account of a client that may manage users. The configuration is
 * optional: without it, only the requests that need Keycloak answer with a 503.
 */
@Injectable()
export class KeycloakAdminService {
	private readonly logger = new Logger(KeycloakAdminService.name)
	private readonly url: string | undefined
	private readonly realm: string | undefined
	private readonly clientId: string | undefined
	private readonly clientSecret: string | undefined
	private accessToken: { value: string; expiresAt: number } | undefined

	constructor(configService: ConfigService) {
		this.url = configService.get<string>('KEYCLOAK_URL')?.replace(/\/+$/, '')
		this.realm = configService.get<string>('KEYCLOAK_REALM')
		this.clientId = configService.get<string>('KEYCLOAK_CLIENTID')
		this.clientSecret = configService.get<string>('KEYCLOAK_CLIENTSECRET')
	}

	/**
	 * Finds a user in Keycloak.
	 * @param ssoId ID of the user in Keycloak.
	 * @returns The user.
	 * @throws NotFoundException if Keycloak does not know the user.
	 * @throws ServiceUnavailableException if Keycloak is not configured or cannot be reached.
	 */
	async findUser(ssoId: string): Promise<KeycloakUser> {
		const response = await this.request('GET', ssoId)

		return (await response.json()) as KeycloakUser
	}

	/**
	 * Changes the given fields of a user, and leaves the others as they are.
	 * @param ssoId ID of the user in Keycloak.
	 * @param changes The fields to change. Attributes are merged with the existing ones.
	 * @throws ConflictException if the username is taken.
	 * @throws NotFoundException if Keycloak does not know the user.
	 * @throws ServiceUnavailableException if Keycloak is not configured or cannot be reached.
	 */
	async updateUser(ssoId: string, changes: Pick<Partial<KeycloakUser>, 'username' | 'attributes'>): Promise<void> {
		// Keycloak clears what an update leaves out, so the whole user has to be sent back.
		const user = await this.findUser(ssoId)

		await this.request('PUT', ssoId, {
			...user,
			...changes,
			attributes: { ...user.attributes, ...changes.attributes },
		})
	}

	private async request(method: 'GET' | 'PUT', ssoId: string, body?: unknown): Promise<Response> {
		const token = await this.getAccessToken()
		const response = await this.fetch(`${this.url}/admin/realms/${this.realm}/users/${encodeURIComponent(ssoId)}`, {
			method,
			headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
			body: body === undefined ? undefined : JSON.stringify(body),
		})

		if (response.status === 404) {
			throw new NotFoundException('User not found')
		}

		if (response.status === 409) {
			throw new ConflictException('This username is already taken')
		}

		if (!response.ok) {
			throw this.unavailable(`${method} user answered ${response.status}`)
		}

		return response
	}

	private async getAccessToken(): Promise<string> {
		if (!this.url || !this.realm || !this.clientId || !this.clientSecret) {
			throw new ServiceUnavailableException('The login server is not configured')
		}

		if (this.accessToken && Date.now() < this.accessToken.expiresAt) {
			return this.accessToken.value
		}

		const response = await this.fetch(`${this.url}/realms/${this.realm}/protocol/openid-connect/token`, {
			method: 'POST',
			body: new URLSearchParams({
				grant_type: 'client_credentials',
				client_id: this.clientId,
				client_secret: this.clientSecret,
			}),
		})

		if (!response.ok) {
			throw this.unavailable(`token request answered ${response.status}`)
		}

		const { access_token, expires_in } = (await response.json()) as { access_token: string; expires_in: number }
		this.accessToken = { value: access_token, expiresAt: Date.now() + expires_in * 1000 - EXPIRY_MARGIN_MS }

		return access_token
	}

	private async fetch(url: string, init: RequestInit): Promise<Response> {
		try {
			return await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
		} catch (error) {
			throw this.unavailable(error instanceof Error ? error.message : String(error))
		}
	}

	private unavailable(reason: string) {
		this.logger.error(`Keycloak request failed: ${reason}`)

		return new ServiceUnavailableException('The login server cannot be reached')
	}
}
