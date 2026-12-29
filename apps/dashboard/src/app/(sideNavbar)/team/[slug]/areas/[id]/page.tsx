import {
	Alert,
	Box,
	Button,
	Grid,
	GridCol,
	Group,
	NumberFormatter,
	Stack,
	Text,
	ThemeIcon,
	Title,
	Tooltip,
} from '@mantine/core'

import { getUserPermissions } from '@/actions/getUser'
import { Protection } from '@/components/Protection'
import ContentWrapper from '@/components/core/ContentWrapper'
import LinkButton from '@/components/core/LinkButton'
import { TextCard } from '@/components/core/card/TextCard'
import { UserDisplay } from '@/components/data/User'
import { getSession, hasRole } from '@/util/auth'
import { getCountryNames } from '@/util/countries'
import { toHumanDate } from '@/util/date'
import prisma from '@/util/db'
import {
	IconAlertCircle,
	IconBlendMode,
	IconCheck,
	IconClockExclamation,
	IconDatabase,
	IconExternalLink,
} from '@tabler/icons-react'
import { Metadata } from 'next'
import Link from 'next/link'
import { EditClaimButton, EditMenu } from './interactivity'
import { Map } from './map'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
	const { id } = await params

	return {
		title: 'Progress Area ' + id.split('-')[0],
	}
}

export default async function Page({ params }: { params: Promise<{ id: string; slug: string }> }) {
	const id = (await params).id
	const slug = (await params).slug
	const session = await getSession()
	const userPermissions = await getUserPermissions(session?.user.id)

	const activePermissions = userPermissions
		.filter((p) => p.buildTeam?.slug == slug || p.buildTeam == null)
		.map((p) => p.permission.id)

	if (hasRole(session, 'edit-claims') || hasRole(session, 'review-claims') || hasRole(session, 'get-claims')) {
		if (!activePermissions.includes('team.claims.edit')) {
			activePermissions.push('team.claims.edit')
		}
		if (!activePermissions.includes('team.claim.list')) {
			activePermissions.push('team.claim.list')
		}
	}

	const canEdit = activePermissions.includes('team.claims.edit') || activePermissions.includes('team.claim.list')

	const claim = await prisma.claim.findUnique({
		where: { id, buildTeam: { slug } },
		include: {
			owner: true,
			buildTeam: { select: { location: true } },
			builders: true,
		},
	})

	if (!claim) throw Error('Could not find Progress Area')

	return (
		<Protection requiredBuildTeam={{ permission: 'team.claim.list', slug }}>
			<ContentWrapper maw="90vw" mih="100vh">
				<Group justify="space-between" w="100%" mt="xl" mb="md">
					<Title order={1}>{claim.name || `Progress Area ${id.split('-')[0]}`}</Title>

					<Group gap="xs">
						<LinkButton
							variant="light"
							color="cyan"
							href={`https://buildtheearth.net/map?claim=${id}`}
							target="_blank"
							rightSection={<IconExternalLink size={14} />}
						>
							Open on Map
						</LinkButton>
						<EditClaimButton claim={claim} buildTeamSlug={slug} disabled={!canEdit} />
						<EditMenu claim={claim as any} buildTeamSlug={slug} userId={session?.user.id!} disabled={!canEdit} />
					</Group>
				</Group>
				<Grid>
					<GridCol span={{ base: 6, lg: 2 }}>
						<TextCard title="Owner" style={{ height: '100%' }}>
							{claim.owner ? <UserDisplay user={claim.owner as any} /> : '-/-'}
						</TextCard>
					</GridCol>
					<GridCol span={{ base: 6, lg: 2 }}>
						<TextCard title="Created At" isText style={{ height: '100%' }}>
							{toHumanDate(claim?.createdAt)}
						</TextCard>
					</GridCol>
					<GridCol span={{ base: 12, md: 6, lg: 4 }}>
						{!claim.active ? (
							<Alert
								variant="light"
								style={{ border: 'calc(0.0625rem* var(--mantine-scale)) solid var(--mantine-color-orange-outline)' }}
								color="orange"
								title="Progress Area is hidden"
								icon={<IconClockExclamation />}
								h="100%"
							>
								This progress area is hidden on the map. Only the owner can see this progress area in their progress
								area list.
							</Alert>
						) : claim.finished ? (
							<Alert
								variant="light"
								style={{ border: 'calc(0.0625rem* var(--mantine-scale)) solid var(--mantine-color-green-outline)' }}
								color="green"
								title="Progress Area is finished"
								icon={<IconClockExclamation />}
								h="100%"
							>
								This progress area has been marked as finished. There is no verification process to verify this
								information.
							</Alert>
						) : (
							<Alert
								variant="light"
								style={{ border: 'calc(0.0625rem* var(--mantine-scale)) solid var(--mantine-color-cyan-outline)' }}
								color="cyan"
								title="Progress Area is under construction"
								icon={<IconClockExclamation />}
								h="100%"
							>
								This progress area is marked as under construction, this means it has not been finished by the owner
								yet.
							</Alert>
						)}
					</GridCol>
					<GridCol span={{ base: 12, md: 6, lg: 4 }}>
						{claim.externalId ? (
							<Alert
								variant="light"
								style={{ border: 'calc(0.0625rem* var(--mantine-scale)) solid var(--mantine-color-blue-outline)' }}
								color="blue"
								title="Progress Area is externally synced"
								icon={<IconBlendMode />}
								h="100%"
							>
								This progress area is synced with your external source. Changes to this progress area might be
								overridden by the external source.
							</Alert>
						) : (
							<Alert
								variant="light"
								style={{ border: 'calc(0.0625rem* var(--mantine-scale)) solid var(--mantine-color-gray-outline)' }}
								color="gray"
								title="Progress Area is not externally synced"
								icon={<IconDatabase />}
								h="100%"
							>
								This progress area is not synced with your external source. If you have progress areas with external
								IDs, then this progress area is not covered by them.
							</Alert>
						)}
					</GridCol>
				</Grid>
				<Title order={2} mt="xl" mb="md">
					Progress Area Information
				</Title>
				<Grid>
					<GridCol span={{ base: 12, md: 6 }}>
						<TextCard title="Name" style={{ height: '100%' }}>
							{claim.name}
						</TextCard>
					</GridCol>
					<GridCol span={{ base: 12, md: 6 }}>
						<TextCard title="City" style={{ height: '100%' }}>
							{claim.city}
						</TextCard>
					</GridCol>
					<GridCol span={{ base: 12, md: 6 }}>
						<TextCard title="Description" style={{ height: '100%' }}>
							<Text lineClamp={5} mah="90%">
								{claim.description}
							</Text>
						</TextCard>
					</GridCol>
					<GridCol span={{ base: 12, md: 6 }}>
						<Stack gap="md">
							<TextCard title="Country" style={{ height: '100%' }}>
								<Text fz="24px" fw={700} lh="1">
									{claim.osmName?.split(', ').at(-1)}
								</Text>
								{getCountryNames(claim.buildTeam.location.split(', ')).includes(
									claim.osmName?.split(', ').at(-1) || '#',
								) ? (
									<Tooltip label="This country is in the Build Team's location list">
										<ThemeIcon color="green" size="md" variant="outline" style={{ border: 'none' }}>
											<IconCheck style={{ width: '70%', height: '70%' }} />
										</ThemeIcon>
									</Tooltip>
								) : (
									<Tooltip label="The country of this progress area is not in the BuildTeam's location list. Please verify the correctness of this progress area!">
										<ThemeIcon color="red" size="md" variant="outline" style={{ border: 'none' }}>
											<IconAlertCircle style={{ width: '70%', height: '70%' }} />
										</ThemeIcon>
									</Tooltip>
								)}
							</TextCard>
							<Grid>
								<GridCol span={6}>
									<TextCard title="Size" isText style={{ height: '100%' }}>
										<NumberFormatter value={claim.size} suffix="m²" thousandSeparator />
									</TextCard>
								</GridCol>
								<GridCol span={6}>
									<TextCard title="Buildings" isText style={{ height: '100%' }}>
										<NumberFormatter value={claim.buildings} thousandSeparator />
									</TextCard>
								</GridCol>
							</Grid>
						</Stack>
					</GridCol>
				</Grid>
				<Title order={2} mt="xl" mb="md">
					Map
				</Title>
				<Box w="100%" h="60vh">
					<Map claim={claim} />
				</Box>
			</ContentWrapper>
		</Protection>
	)
}
