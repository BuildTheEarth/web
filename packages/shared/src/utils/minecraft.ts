const HEAD_ROUTE = '/api/minecraft/head'

const MINECRAFT_NAME = /^[a-zA-Z0-9_]{2,16}$/

const DAY = 60 * 60 * 24

const HEAD_SOURCES = [
	(name: string) => `https://mineskin.eu/helm/${name}/100.png`,
	(name: string) => `https://mc-heads.net/avatar/${name}/100.png`,
]

export function minecraftHeadUrl(name?: string | null): string | undefined {
	const trimmed = name?.trim()
	return trimmed && MINECRAFT_NAME.test(trimmed) ? `${HEAD_ROUTE}/${trimmed}` : undefined
}

export async function minecraftHeadResponse(name: string): Promise<Response> {
	if (!MINECRAFT_NAME.test(name)) {
		return new Response('Invalid Minecraft name', { status: 400 })
	}

	for (const source of HEAD_SOURCES) {
		try {
			const init: RequestInit & { next: { revalidate: number } } = {
				next: { revalidate: DAY },
				signal: AbortSignal.timeout(5000),
			}
			const res = await fetch(source(name.toLowerCase()), init)

			if (res.ok && res.headers.get('content-type')?.startsWith('image/png')) {
				return new Response(await res.arrayBuffer(), {
					headers: {
						'Content-Type': 'image/png',
						'Cache-Control': `public, max-age=${DAY}, stale-while-revalidate=${DAY * 7}`,
					},
				})
			}
		} catch {
			// Try the next source
		}
	}

	return new Response('Minecraft head not available', {
		status: 404,
		headers: { 'Cache-Control': 'public, max-age=300' },
	})
}
