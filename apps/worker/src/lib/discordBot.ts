import { z } from 'zod'

export type DiscordDmResult = {
	success: string[]
	failure: string[]
}

export enum DiscordBotEmojisRaw {
	WARN = '<:warn:1441532241628102686>',
	UNMUTE = '<:unmute:1441532234573156433>',
	UNBAN = '<:unban:1441532232627130548>',
	MUTE = '<:mute:1441532230643224587>',
	KICK = '<:kick:1441532228550131725>',
	INVALID = '<:invalid:1441532226427813901>',
	INFORMATION = '<:information:1441532225119191175>',
	INPROGRESS = '<:inprogress:1441532224473268234>',
	FORWARDED = '<:forwarded:1441532223298863305>',
	DUPLICATE = '<:duplicate:1441532221470146663>',
	DENIED = '<:denied:1441532217779294350>',
	BAN = '<:ban:1441532215828676790>',
	APPROVED = '<:approved:1441532214562128034>',
}
export enum DiscordBotEmojis {
	WARN = 'WARN',
	UNMUTE = 'UNMUTE',
	UNBAN = 'UNBAN',
	MUTE = 'MUTE',
	KICK = 'KICK',
	INVALID = 'INVALID',
	INFORMATION = 'INFORMATION',
	INPROGRESS = 'INPROGRESS',
	FORWARDED = 'FORWARDED',
	DUPLICATE = 'DUPLICATE',
	DENIED = 'DENIED',
	BAN = 'BAN',
	APPROVED = 'APPROVED',
}

export type DiscordTeamRoleKey = 'TEAM_OWNER' | 'BUILD_TEAM_STAFF'

export const discordBotMessageMessageSchema = z.object({
	title: z.string(),
	emoji: z.nativeEnum(DiscordBotEmojis),
	body: z.string(),
	footer: z.string().optional(),
})

export function escapeControlCharacters(text: string): string {
	return text.replaceAll('\r', '\\r').replaceAll('\n', '\\n')
}

export async function sendDiscordDm(
	message: string | z.infer<typeof discordBotMessageMessageSchema>,
	users: string[],
): Promise<DiscordDmResult> {
	try {
		if (typeof message === 'string') {
			message = {
				body: message,
				title: 'You recieved a message',
				emoji: DiscordBotEmojis.INFORMATION,
			}
		}
		// TODO: Release: remove beta info
		const content = `## ${DiscordBotEmojisRaw[message.emoji]} ${message.title}\n\n${message.body}${
			message.footer ? `\n\n-# ${message.footer} (ℹ️: This system is currently in beta, expect bugs)` : ''
		}`

		const escapedContent = escapeControlCharacters(content)

		const res = await fetch(process.env.DISCORD_BOT_API_URL + '/api/v1/website/message/blank', {
			method: 'POST',
			headers: {
				'Content-type': 'application/json',
				authorization: `Bearer ${process.env.DISCORD_BOT_SECRET}`,
			},
			body: JSON.stringify({ params: { text: escapedContent }, ids: users }),
		})
		if (!res.ok) {
			const text = await res.text().catch(() => '')
			throw new Error(`Status ${res.status} - ${text}`)
		}
		const json = await res.json()
		return {
			success: json.success || [],
			failure: json.failed || [],
		}
	} catch (e) {
		console.error(e)
		return {
			success: [],
			failure: users,
		}
	}
}

export async function updateBuilderRole(discordId: string, isBuilder: boolean): Promise<boolean> {
	try {
		const res = await fetch(process.env.DISCORD_BOT_API_URL + '/api/v1/builder/' + discordId, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${process.env.DISCORD_BOT_SECRET}`,
			},
			body: JSON.stringify({ add: isBuilder }),
		})

		if (!res.ok) {
			const text = await res.text().catch(() => '')
			throw new Error(`Status ${res.status} - ${text}`)
		}
		return true
	} catch (e) {
		console.error(e)
		return false
	}
}

export async function modifyDiscordRoles(
	discordId: string,
	add: boolean,
	roles: DiscordTeamRoleKey[],
): Promise<{
	notFound: boolean
	modified: string[]
	failed: { roleKey: string; error: string }[]
}> {
	const res = await fetch(process.env.DISCORD_BOT_API_URL + '/api/v1/role/' + discordId, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${process.env.DISCORD_BOT_SECRET}`,
		},
		body: JSON.stringify({ add, roles }),
	})

	if (res.status === 404) {
		return { notFound: true, modified: [], failed: [] }
	}

	if (!res.ok) {
		const text = await res.text().catch(() => '')
		throw new Error(`Status ${res.status} - ${text}`)
	}

	const json = (await res.json()) as {
		results?: {
			main?: { success?: string[]; failure?: { roleKey: string; error: string }[] }
			staff?: { success?: string[]; failure?: { roleKey: string; error: string }[] }
		}
	}

	const servers = [json.results?.main, json.results?.staff]

	const modified = new Set(servers.flatMap((s) => s?.success ?? []))

	const failed = roles
		.filter((role) => !modified.has(role))
		.map((role) => ({
			roleKey: role,
			error:
				servers.flatMap((s) => s?.failure ?? []).find((f) => f.roleKey === role)?.error ?? 'Not modified by the bot',
		}))

	return { notFound: false, modified: [...modified], failed }
}
