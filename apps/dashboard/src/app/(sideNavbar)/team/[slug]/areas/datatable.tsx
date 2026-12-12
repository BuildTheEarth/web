'use client'

import {
	ActionIcon,
	Code,
	Group,
	Menu,
	MenuDivider,
	MenuDropdown,
	MenuItem,
	MenuLabel,
	MenuTarget,
	rem,
	Text,
	ThemeIcon,
	Tooltip,
} from '@mantine/core'
import {
	IconBlendMode,
	IconCirclesRelation,
	IconDots,
	IconEdit,
	IconExternalLink,
	IconEye,
	IconId,
	IconTrash,
	IconUserExclamation,
} from '@tabler/icons-react'
import { redirect, usePathname, useRouter, useSearchParams } from 'next/navigation'

import { deleteClaim } from '@/actions/buildTeams'
import { adminDeleteClaim } from '@/actions/claims'
import { BuildTeamDisplay } from '@/components/data/BuildTeam'
import { UserDisplay } from '@/components/data/User'
import { ACTION_COLORS } from '@/util/actions'
import { useClipboard } from '@mantine/hooks'
import { closeAllModals, modals, openConfirmModal } from '@mantine/modals'
import type { Claim } from '@repo/db'
import { DataTable } from 'mantine-datatable'
import Link from 'next/link'
import { EditClaimModal, TransferClaimModal } from './[id]/interactivity'

export default function ClaimsDatatable({
	claims,
	count,
	userId,
	permissions,
	buildTeamSlug,
}: {
	claims: Claim[]
	count: number
	buildTeamSlug: string
	userId: string
	permissions?: string[]
}) {
	const router = useRouter()
	const params = useSearchParams()
	const pathname = usePathname()
	const page = Number(params.get('page')) || 1
	const clipboard = useClipboard({ timeout: 500 })

	return (
		<DataTable
			minHeight={500}
			columns={[
				{
					accessor: 'id',
					title: '#',
					render: ({ id, externalId }) => (
						<Group gap={4}>
							<Code>{id.split('-')[0]}</Code>
							{externalId ? (
								<Tooltip label="This progress area has an external ID">
									<ThemeIcon color="yellow" size="sm" variant="light">
										<IconCirclesRelation size={16} />
									</ThemeIcon>
								</Tooltip>
							) : null}
						</Group>
					),
					width: 140,
				},
				{
					accessor: 'name',
					width: 430,
				},

				{
					accessor: 'center',
					render: ({ center }) => <Code>{center}</Code>,
					visibleMediaQuery: '(min-width: 64em)', // md
				},
				{
					accessor: 'city',
				},
				{
					accessor: 'owner',
					title: 'Owner',
					visibleMediaQuery: '(min-width: 64em)', // md
					render: ({ owner }: any) => (owner ? <UserDisplay user={owner} /> : ''),
				},
				{
					accessor: '',
					title: '',
					textAlign: 'right',
					render: (claim: Claim) => (
						<Group gap={4} justify="right" wrap="nowrap">
							<ActionIcon
								size="sm"
								variant="subtle"
								color="cyan"
								aria-label="View Details"
								component={Link}
								href={`/team/${buildTeamSlug}/areas/${claim.id}`}
								rel="noopener"
							>
								<IconEye size={16} />
							</ActionIcon>
							<Menu>
								<MenuTarget>
									<ActionIcon size="sm" variant="subtle" color="gray" aria-label="More Actions">
										<IconDots size={16} />
									</ActionIcon>
								</MenuTarget>
								<MenuDropdown>
									<MenuItem
										leftSection={<IconEye style={{ width: rem(14), height: rem(14) }} />}
										color={ACTION_COLORS.view}
										aria-label="View Details"
										component={Link}
										href={`/team/${buildTeamSlug}/areas/${claim.id}`}
										rel="noopener"
									>
										View Details
									</MenuItem>
									<MenuDivider />
									<MenuItem
										leftSection={<IconId style={{ width: rem(14), height: rem(14) }} />}
										aria-label="Copy ID"
										onClick={() => clipboard.copy(claim.id)}
									>
										Copy ID
									</MenuItem>
									{claim.externalId && (
										<MenuItem
											leftSection={<IconCirclesRelation style={{ width: rem(14), height: rem(14) }} />}
											aria-label="Copy External ID"
											onClick={() => clipboard.copy(claim.externalId)}
										>
											Copy External ID
										</MenuItem>
									)}
									<MenuDivider />
									<MenuItem
										leftSection={<IconExternalLink style={{ width: rem(14), height: rem(14) }} />}
										color={ACTION_COLORS.view}
										aria-label="Open on Website"
										component={Link}
										target="_blank"
										href={`https://buildtheearth.net/map?claim=${claim.id}`}
									>
										Open on Website
									</MenuItem>
									<MenuDivider />
									<MenuItem
										leftSection={<IconEdit style={{ width: rem(14), height: rem(14) }} />}
										color="yellow"
										aria-label="Edit Progress Area"
										disabled={!permissions?.includes('team.claims.edit') && !permissions?.includes('team.claim.list')}
										onClick={() =>
											modals.open({
												id: 'edit-claim',
												title: 'Edit Progress Area',
												centered: true,
												size: 'lg',
												children: <EditClaimModal {...claim} buildTeamSlug={buildTeamSlug} />,
											})
										}
									>
										Edit Progress Area
									</MenuItem>
									<MenuDivider />
									<MenuLabel>Danger Zone</MenuLabel>
									<MenuItem
										leftSection={<IconUserExclamation style={{ width: rem(14), height: rem(14) }} />}
										color="red"
										aria-label="Transfer Progress Area"
										disabled={!permissions?.includes('team.claims.edit')}
										onClick={() =>
											modals.open({
												id: 'transfer-claim',
												title: 'Transfer Progress Area',
												centered: true,
												children: <TransferClaimModal claimId={claim.id} />,
											})
										}
									>
										Transfer Progress Area
									</MenuItem>
									<MenuItem
										leftSection={<IconTrash style={{ width: rem(14), height: rem(14) }} />}
										color="red"
										aria-label="Delete Progress Area"
										rel="noopener"
										disabled={!permissions?.includes('team.claim.list')}
										onClick={() =>
											openConfirmModal({
												title: 'Delete Progress Area',
												centered: true,
												confirmProps: { color: 'red' },
												children: (
													<Text size="sm">
														Are you sure you want to delete this progress area? This action is irreversible and will
														cause data mutations.
													</Text>
												),
												labels: { confirm: 'Delete', cancel: 'Cancel' },
												onConfirm: () => {
													deleteClaim({ removeId: claim.id, buildTeamSlug })
													closeAllModals()
												},
											})
										}
									>
										Delete Progress Area
									</MenuItem>
								</MenuDropdown>
							</Menu>
						</Group>
					),
				},
			]}
			records={claims}
			recordsPerPage={20}
			totalRecords={count}
			page={page}
			onPageChange={(page) =>
				router.push(`${pathname}?${new URLSearchParams({ ...Object.fromEntries(params), page: page + '' }).toString()}`)
			}
			noRecordsText="No Progress Areas found"
		/>
	)
}
