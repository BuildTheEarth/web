import { minecraftHeadResponse } from '@repo/shared/utils/minecraft'

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
	const { name } = await params
	return minecraftHeadResponse(name)
}
