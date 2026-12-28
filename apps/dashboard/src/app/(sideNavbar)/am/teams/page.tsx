import { Group, Title } from '@mantine/core'

import ContentWrapper from '@/components/core/ContentWrapper'
import { Protection } from '@/components/Protection'
import prisma from '@/util/db'
import { IconExternalLink } from '@tabler/icons-react'
import { Metadata } from 'next'
import LinkButton from '@/components/core/LinkButton'
import BuildTeamsDatatable from './datatable'
import { SearchBuildTeams } from './interactivity'

export const metadata: Metadata = {
	title: 'Build Teams',
}
export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string; query?: string }> }) {
	const page = (await searchParams).page
	const searchQuery = (await searchParams).query
	const buildTeamCount = await prisma.buildTeam.count({
		where: searchQuery
			? {
					OR: [
						{ name: { contains: searchQuery || undefined } },
						{ slug: { contains: searchQuery || undefined } },
						{ location: { contains: searchQuery || undefined } },
						{ invite: { contains: searchQuery || undefined } },
						{ ip: { contains: searchQuery || undefined } },
						{ members: { some: { ssoId: { contains: searchQuery || undefined } } } },
						{ creator: { ssoId: { contains: searchQuery || undefined } } },
					],
				}
			: undefined,
	})
	const buildTeams = await prisma.buildTeam.findMany({
		take: 20,
		skip: (Number(page || '1') - 1) * 20,
		where: searchQuery
			? {
					OR: [
						{ name: { contains: searchQuery || undefined } },
						{ slug: { contains: searchQuery || undefined } },
						{ location: { contains: searchQuery || undefined } },
						{ invite: { contains: searchQuery || undefined } },
						{ ip: { contains: searchQuery || undefined } },
						{ members: { some: { ssoId: { contains: searchQuery || undefined } } } },
						{ creator: { ssoId: { contains: searchQuery || undefined } } },
					],
				}
			: undefined,
		include: { creator: { select: { id: true, username: true, ssoId: true, minecraft: true } } },
		omit: {
			webhook: true,
			token: true,
		},
	})

	return (
		<Protection requiredRole="get-teams">
			<ContentWrapper maw="90vw">
				<Group justify="space-between" w="100%" mt="xl" mb="md">
					<Title order={1}>Build Teams</Title>
					<Group gap="xs">
						<LinkButton
							variant="light"
							color="cyan"
							href={`https://buildtheearth.net/teams`}
							target="_blank"
							rightSection={<IconExternalLink size={14} />}
						>
							Open Page
						</LinkButton>
					</Group>
				</Group>
				<SearchBuildTeams mb="md" maw={{ base: '100%', md: '60%', lg: '30%' }} />
				<BuildTeamsDatatable buildTeams={buildTeams} count={buildTeamCount} />
			</ContentWrapper>
		</Protection>
	)
}
