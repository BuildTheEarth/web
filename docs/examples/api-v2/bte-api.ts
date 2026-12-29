/**
 * Client for the BuildTheEarth API v2 that takes care of the access token.
 *
 * Copy this file into your project. It has no dependencies and needs Node.js 18 or
 * newer. Keep it on a server: it holds the API token of your team.
 *
 * ```ts
 * const api = new BteApi({ buildTeamId: '…', token: '…' })
 * const areas = await api.request('GET', '/areas', { query: { limit: 50 } })
 * ```
 */

/** Renews the access token this long before it expires, so it cannot run out during a request. */
const RENEW_BEFORE_MS = 60_000

export interface BteApiOptions {
	/** The ID of your build team. */
	buildTeamId: string
	/** The API token of your build team, from the dashboard. Not the access token. */
	token: string
	baseUrl?: string
}

export interface BteRequestOptions {
	query?: Record<string, string | number | boolean>
	/** Sent as JSON, or as it is when it is a FormData (for image uploads). */
	body?: unknown
}

/** Thrown when the API answers with an error. */
export class BteApiError extends Error {
	readonly status: number

	constructor(status: number, message: string) {
		super(message)
		this.name = 'BteApiError'
		this.status = status
	}
}

export class BteApi {
	private readonly buildTeamId: string
	private readonly token: string
	private readonly baseUrl: string
	private accessToken?: string
	private expiresAt = 0
	private renewal?: Promise<string>

	constructor({ buildTeamId, token, baseUrl = 'https://api.buildtheearth.net/v2' }: BteApiOptions) {
		this.buildTeamId = buildTeamId
		this.token = token
		this.baseUrl = baseUrl
	}

	/**
	 * Sends a request and returns the parsed response, `{ status, message, data }` for
	 * most routes.
	 * @throws BteApiError if the API answers with an error.
	 */
	async request<T = any>(method: string, path: string, options: BteRequestOptions = {}): Promise<T> {
		const accessToken = await this.getAccessToken()
		let response = await this.send(method, path, options, accessToken)

		// The access token was refused before it expired, so get a new one and try once more.
		if (response.status === 401) {
			if (this.accessToken === accessToken) this.accessToken = undefined
			response = await this.send(method, path, options, await this.getAccessToken())
		}

		return await this.parse<T>(response)
	}

	private async getAccessToken(): Promise<string> {
		if (this.accessToken && Date.now() < this.expiresAt - RENEW_BEFORE_MS) {
			return this.accessToken
		}

		// Requests that run at the same time share one renewal.
		this.renewal ??= this.renew().finally(() => {
			this.renewal = undefined
		})

		return await this.renewal
	}

	private async renew(): Promise<string> {
		const response = await this.send('POST', '/auth/token', {
			body: { buildTeamId: this.buildTeamId, token: this.token },
		})
		const { data } = await this.parse<{ data: { access_token: string; expires_in: number } }>(response)

		this.accessToken = data.access_token
		this.expiresAt = Date.now() + data.expires_in * 1000

		return data.access_token
	}

	private async send(method: string, path: string, { query, body }: BteRequestOptions, accessToken?: string) {
		const url = new URL(this.baseUrl + path)
		for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, String(value))

		const isJson = body !== undefined && !(body instanceof FormData)

		return await fetch(url, {
			method,
			headers: {
				...(isJson ? { 'Content-Type': 'application/json' } : {}),
				...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
			},
			body: isJson ? JSON.stringify(body) : (body as FormData | undefined),
		})
	}

	private async parse<T>(response: Response): Promise<T> {
		const content = await response.json().catch(() => undefined)

		if (!response.ok) {
			throw new BteApiError(response.status, content?.message ?? response.statusText)
		}

		return content as T
	}
}
