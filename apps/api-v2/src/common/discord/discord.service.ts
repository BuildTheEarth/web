import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

/** How long a request waits for the Discord bot. */
const REQUEST_TIMEOUT_MS = 5000

/**
 * Asks the BuildTheEarth Discord bot about members of the server.
 */
@Injectable()
export class DiscordService {
	private readonly logger = new Logger(DiscordService.name)
	private readonly url: string | undefined
	private readonly secret: string | undefined

	constructor(configService: ConfigService) {
		this.url = configService.get<string>('DISCORD_BOT_API_URL')?.replace(/\/+$/, '')
		this.secret = configService.get<string>('DISCORD_BOT_SECRET')
	}

	/**
	 * Checks whether someone is on the BuildTheEarth server.
	 *
	 * Like in the dashboard, everyone counts as being on it when the bot is not
	 * configured or cannot answer, so that an outage does not block applications.
	 * @param discordId The Discord ID to check.
	 */
	async isOnServer(discordId: string): Promise<boolean> {
		if (!this.url || !this.secret) {
			this.logger.warn('DISCORD_BOT_API_URL or DISCORD_BOT_SECRET is not set. Skipped the server membership check.')
			return true
		}

		try {
			const response = await fetch(`${this.url}/api/v1/builder/${encodeURIComponent(discordId)}`, {
				headers: { Authorization: `Bearer ${this.secret}` },
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
			})

			if (response.status === 404) {
				return false
			}

			if (!response.ok) {
				this.logger.warn(`Server membership check answered ${response.status}, allowing the user`)
				return true
			}

			const body = (await response.json()) as { error?: string } | null

			return body?.error !== 'NOT_FOUND'
		} catch (error) {
			this.logger.warn(
				`Server membership check failed, allowing the user: ${error instanceof Error ? error.message : error}`,
			)
			return true
		}
	}
}
