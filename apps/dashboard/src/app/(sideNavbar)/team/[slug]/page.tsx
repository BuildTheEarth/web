import Anchor from '@/components/core/Anchor'
import LinkButton from '@/components/core/LinkButton'
import { TextCard } from '@/components/core/card/TextCard'
import ContentWrapper from '@/components/core/ContentWrapper'
import { BuildTeamDisplay } from '@/components/data/BuildTeam'
import { UserDisplay } from '@/components/data/User'
import { getSession, hasRole } from '@/util/auth'
import { Protection } from '@/components/Protection'
import { getCountryNames } from '@/util/countries'
import { toHumanDate } from '@/util/date'
import prisma from '@/util/db'
import { SafeHtml } from '@repo/shared'
import {
	Alert,
	Button,
	Flex,
	Grid,
	GridCol,
	Group,
	Image,
	NumberFormatter,
	ScrollAreaAutosize,
	SimpleGrid,
	Text,
	Title,
} from '@mantine/core'
import {
	IconAlertCircle,
	IconBrandDiscord,
	IconBrandMinecraft,
	IconCalendar,
	IconCamera,
	IconEdit,
	IconExternalLink,
	IconForms,
	IconInfoSmall,
	IconMap,
	IconPhoto,
	IconPolygon,
	IconTag,
	IconUser,
	IconUsers,
} from '@tabler/icons-react'
import { Metadata } from 'next'
import { EditMenu } from './interactivity'

export const metadata: Metadata = {
	title: 'Build Team',
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
	const slug = (await params).slug
	const session = await getSession()
	const canEditTeam = hasRole(session, 'edit-teams') || hasRole(session, 'get-teams') || hasRole(session, 'get-team')

	const hasStaffRole =
		canEditTeam ||
		hasRole(session, 'get-applications') ||
		hasRole(session, 'edit-applications') ||
		hasRole(session, 'get-claims') ||
		hasRole(session, 'get-team-members')

	const team = await prisma.buildTeam.findFirst({
		where: { slug },
		include: {
			creator: { select: { id: true, username: true, ssoId: true, minecraft: true } },
			UserPermission: {
				where: { user: { ssoId: session?.user.id } },
				select: {
					permission: {
						select: {
							defaultValue: true,
							description: true,
							global: true,
							id: true,
						},
					},
				},
			},
			_count: {
				select: {
					claims: true,
					members: true,
					showcases: true,
					Application: true,
				},
			},
		},
		omit: {
			webhook: true,
			token: true,
		},
	})
	if (!team) throw Error('Could not find Build Team')

	const hasEditPermission =
		hasRole(session, 'edit-teams') || team.UserPermission.some((p) => p.permission.id === 'team.settings.edit')

	return (
		<Protection requiredBuildTeam={{ permission: 'any', slug }}>
			<ContentWrapper maw="90vw">
				<Group justify="space-between" w="100%" mt="xl" mb="md">
					<Title order={1}>{team.name}</Title>
					<Group gap="xs">
						<LinkButton
							variant="light"
							color="cyan"
							href={`https://buildtheearth.net/teams/${team.slug}`}
							target="_blank"
							rightSection={<IconExternalLink size={14} />}
						>
							Open on Website
						</LinkButton>
						<LinkButton
							variant="light"
							color="yellow"
							href={`/team/${team.slug}/edit`}
							rightSection={<IconEdit size={14} />}
							disabled={!hasEditPermission}
						>
							Edit Information
						</LinkButton>
						<EditMenu team={team} />
					</Group>
				</Group>
				{team.UserPermission.length <= 0 && !hasStaffRole && (
					<Alert
						variant="light"
						color="yellow"
						title="Limited Permissions"
						mb="md"
						icon={<IconAlertCircle />}
						style={{ border: 'calc(0.0625rem* var(--mantine-scale)) solid var(--mantine-color-yellow-outline)' }}
					>
						You do not have direct permissions to edit or manage this BuildTeam. You can still view its information here
						but you will not be able to make any changes.
					</Alert>
				)}
				{!team.allowApplications ? (
					<Alert
						variant="light"
						style={{ border: 'calc(0.0625rem* var(--mantine-scale)) solid var(--mantine-color-yellow-outline)' }}
						color="yellow"
						mb="md"
						title="Disabled Applications"
						icon={<IconForms />}
					>
						The applications to {team.name} are disabled. This means that no new applications can be submitted to this
						Build Team. This might be due to a high number of pending applications, or other reasons.
					</Alert>
				) : undefined}
				<SimpleGrid cols={{ base: 1, md: 2 }}>
					<Flex h="100%" mih={50} gap="md" justify="flex-start" align="flex-start" direction="column">
						<TextCard
							title={`About ${team.name}`}
							icon={IconInfoSmall}
							style={{ width: '100%', height: '100%', flexGrow: 1 }}
						>
							<ScrollAreaAutosize h="100%" type="auto" offsetScrollbars>
								<SafeHtml html={team.about} />
							</ScrollAreaAutosize>
						</TextCard>
						<TextCard title="Locations / Countries" icon={IconMap} style={{ width: '100%' }}>
							{getCountryNames(team.location.split(',')).join(', ')}
						</TextCard>
					</Flex>
					<Grid>
						<GridCol span={12}>
							<TextCard title="Banner" icon={IconPhoto}>
								<Image
									src={team.backgroundImage}
									alt="Banner"
									style={{ aspectRatio: '16 / 9' }}
									w="100%"
									radius="default"
								/>
							</TextCard>
						</GridCol>
						<GridCol span={{ base: 12, sm: 6, md: 12, lg: 6 }}>
							<TextCard title="Public Representation" icon={IconCamera}>
								<BuildTeamDisplay team={team} />
							</TextCard>
						</GridCol>
						<GridCol span={{ base: 12, sm: 6, md: 12, lg: 6 }}>
							<TextCard title="Team Owner" icon={IconUser}>
								<UserDisplay user={team.creator as any} />
							</TextCard>
						</GridCol>
						<GridCol span={{ base: 6, lg: 4 }}>
							<TextCard title="Discord Link" icon={IconBrandDiscord}>
								{team.invite ? (
									<Anchor href={team.invite} target="_blank">
										{team.invite.replace('https://discord', '')}
									</Anchor>
								) : (
									<Text c="dimmed">None</Text>
								)}
							</TextCard>
						</GridCol>
						<GridCol span={{ base: 6, lg: 5 }}>
							<TextCard title="Server IP" icon={IconBrandMinecraft} isText>
								{team.ip || 'None'}
							</TextCard>
						</GridCol>
						<GridCol span={{ base: 5, lg: 3 }}>
							<TextCard title="Slug" icon={IconTag}>
								{team.slug}
							</TextCard>
						</GridCol>
						<GridCol span={{ base: 7, lg: 6 }} h="100%">
							<TextCard title="Minecraft Version" icon={IconBrandMinecraft} style={{ height: '100%' }}>
								{team.version}
							</TextCard>
						</GridCol>

						<GridCol span={{ base: 12, lg: 6 }} h="100%">
							<TextCard title="Created At" isText icon={IconCalendar} style={{ height: '100%' }}>
								{toHumanDate(team.createdAt)}
							</TextCard>
						</GridCol>
					</Grid>
				</SimpleGrid>
				<Title order={2} mt="xl" mb="md">
					Statistics
				</Title>
				<Grid>
					<GridCol span={{ base: 12, xs: 6, lg: 3 }}>
						<TextCard title="Members" icon={IconUsers} isText>
							<NumberFormatter value={team._count.members} thousandSeparator suffix=" Members" />
						</TextCard>
					</GridCol>
					<GridCol span={{ base: 12, xs: 6, lg: 3 }}>
						<TextCard title="Applications" icon={IconForms}>
							<Text fz="24px" fw={700} lh="1" pb={0}>
								<NumberFormatter value={team._count.Application} thousandSeparator suffix=" Applications" />
							</Text>
						</TextCard>
					</GridCol>
					<GridCol span={{ base: 12, xs: 6, lg: 3 }}>
						<TextCard title="Progress Areas" icon={IconPolygon} isText>
							<NumberFormatter value={team._count.claims} thousandSeparator suffix=" Progress Areas" />
						</TextCard>
					</GridCol>
					<GridCol span={{ base: 12, xs: 6, lg: 3 }}>
						<TextCard title="Showcase Images" icon={IconPhoto} isText>
							<NumberFormatter value={team._count.showcases} thousandSeparator suffix=" Images" />
						</TextCard>
					</GridCol>
				</Grid>
			</ContentWrapper>
		</Protection>
	)
}
