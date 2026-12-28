import { Avatar, Group, Text } from '@mantine/core'
import { minecraftHeadUrl } from '@repo/shared/utils/minecraft'

export function UserDisplay({
	user,
}: {
	user: { id: string; username?: string | null; ssoId?: string; minecraft?: string | null }
}) {
	const head = minecraftHeadUrl(user.minecraft)

	return (
		<Group gap="sm" key={user.id || user.ssoId} c="dark.0" td="none">
			<Avatar color="initials" name={user.username!} src={head} radius={head ? 'sm' : undefined} size={30}>
				{(user.username || user.ssoId!)[0].toUpperCase()}
			</Avatar>
			<Text fz="sm" fw={500}>
				{user.username || user.ssoId!.slice(0, 10)}
			</Text>
		</Group>
	)
}
