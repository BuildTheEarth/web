'use client'

import { deleteClaim, editClaim } from '@/actions/buildTeams'
import { transferClaim } from '@/actions/claimEditor'
import { adminChangeTeam } from '@/actions/claims'
import { BuildTeamDisplay } from '@/components/data/BuildTeam'
import { BuildTeamSelect } from '@/components/input/BuildTeamSelect'
import { UserSelect } from '@/components/input/UserSelect'
import { useFormAction, useFormActions } from '@/hooks/useFormAction'
import { ACTION_COLORS } from '@/util/actions'
import { hasRole } from '@/util/auth'
import {
	ActionIcon,
	Button,
	Group,
	Menu,
	MenuDivider,
	MenuDropdown,
	MenuItem,
	MenuLabel,
	MenuTarget,
	Paper,
	rem,
	SimpleGrid,
	Switch,
	Text,
	Textarea,
	TextInput,
	Title,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { useClipboard } from '@mantine/hooks'
import { closeAllModals, modals, openConfirmModal } from '@mantine/modals'
import { showNotification } from '@mantine/notifications'
import type { BuildTeam, Claim } from '@repo/db'
import {
	IconCirclesRelation,
	IconDeviceFloppy,
	IconDots,
	IconEdit,
	IconExternalLink,
	IconId,
	IconTransfer,
	IconTrash,
	IconUserExclamation,
} from '@tabler/icons-react'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export function EditClaimButton({
	claim,
	buildTeamSlug,
	disabled,
}: {
	claim: Claim
	buildTeamSlug: string
	disabled?: boolean
}) {
	return (
		<Button
			color="yellow"
			variant="light"
			disabled={disabled}
			leftSection={<IconEdit size={14} />}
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
		</Button>
	)
}

export function EditMenu({
	buildTeamSlug,
	userId,
	claim,
	disabled,
}: {
	claim: Claim & { buildTeam: BuildTeam }
	buildTeamSlug: string
	userId: string
	disabled?: boolean
}) {
	const session = useSession()
	const clipboard = useClipboard({ timeout: 500 })

	return (
		<Menu>
			<MenuTarget>
				<ActionIcon
					size="lg"
					variant="subtle"
					color="gray"
					aria-label="More Actions"
					disabled={disabled ?? !hasRole(session.data, 'edit-claims')}
				>
					<IconDots style={{ width: '70%', height: '70%' }} stroke={1.5} />
				</ActionIcon>
			</MenuTarget>
			<MenuDropdown>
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
					aria-label="Open on Map"
					component={Link}
					target="_blank"
					href={`https://buildtheearth.net/map?claim=${claim.id}`}
				>
					Open on Map
				</MenuItem>
				<MenuDivider />
				<MenuItem
					leftSection={<IconEdit style={{ width: rem(14), height: rem(14) }} />}
					color="yellow"
					aria-label="Edit Progress Area"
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
					onClick={() =>
						openConfirmModal({
							title: 'Delete Progress Area',
							centered: true,
							confirmProps: { color: 'red' },
							children: (
								<Text size="sm">
									Are you sure you want to delete this progress area? This action is irreversible and will cause data
									mutations.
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
	)
}

export function EditClaimModal(
	props: {
		isAdd?: boolean
		buildTeamSlug: string
	} & Partial<Claim> & { id: string },
) {
	const router = useRouter()
	const form = useForm({
		initialValues: {
			id: props.id,
			name: props.name || '',
			city: props.city || '',
			description: props.description || '',
			externalId: props.externalId || '',
			active: props.active ?? false,
			finished: props.finished ?? false,
		},
	})
	const [[editClaimAction, deleteClaimAction], isPending] = useFormActions([editClaim, deleteClaim])

	const handleSubmit = (values: typeof form.values) => {
		editClaimAction({
			...values,
			buildTeamSlug: props.buildTeamSlug,
		})
		modals.closeAll()
	}

	return (
		<form onSubmit={form.onSubmit(handleSubmit)}>
			<TextInput
				mt="md"
				placeholder="Progress Area Name"
				label="Name"
				description="Name of the progress area"
				{...form.getInputProps('name')}
			/>
			<TextInput
				mt="md"
				placeholder="City"
				label="City"
				description="City location of the progress area"
				{...form.getInputProps('city')}
			/>
			<Textarea
				mt="md"
				placeholder="Progress Area description..."
				label="Description"
				description="Description of the progress area"
				autosize
				minRows={3}
				{...form.getInputProps('description')}
			/>
			<TextInput
				mt="md"
				placeholder="External ID (optional)"
				label="External ID"
				description="External identifier for this progress area"
				{...form.getInputProps('externalId')}
			/>
			<SimpleGrid cols={{ base: 1, sm: 2 }} mt="lg">
				<Switch
					label="Active"
					description="Visible on the map"
					{...form.getInputProps('active', { type: 'checkbox' })}
				/>
				<Switch
					label="Finished"
					description="Mark as completed"
					{...form.getInputProps('finished', { type: 'checkbox' })}
				/>
			</SimpleGrid>
			<Group mt="xl" justify="space-between">
				<Button type="submit" color="green" leftSection={<IconDeviceFloppy size={14} />} loading={isPending}>
					Save Changes
				</Button>
				<Button
					variant="outline"
					onClick={() => {
						deleteClaimAction({ removeId: props.id, buildTeamSlug: props.buildTeamSlug })
						modals.closeAll()
						router.push(`/team/${props.buildTeamSlug}/areas`)
					}}
					leftSection={<IconTrash size={14} />}
					color="red"
					loading={isPending}
				>
					Delete Progress Area
				</Button>
			</Group>
		</form>
	)
}

export function ChangeBuildTeamModal({ claim }: { claim: Claim & { buildTeam: BuildTeam } }) {
	const [changeTeamAction, isPending] = useFormAction(adminChangeTeam)
	const [destinationTeam, setDestinationTeam] = useState<string | null>(null)
	return (
		<>
			<Title order={5} mb="sm">
				Active Build Team
			</Title>
			<Paper withBorder p="md" w="fit-content">
				<BuildTeamDisplay team={claim.buildTeam} />
			</Paper>
			<Title order={5} mt="md" mb="sm">
				New Build Team
			</Title>
			<BuildTeamSelect
				onChange={setDestinationTeam}
				searchable
				id="destinationTeam"
				description="Select the Team you want to transfer the progress area to."
			/>
			<Button
				type="submit"
				mt="md"
				fullWidth
				leftSection={<IconTransfer size={14} />}
				loading={isPending}
				disabled={!destinationTeam}
				onClick={() => {
					changeTeamAction({ claimId: claim.id, teamId: destinationTeam })
					modals.closeAll()
				}}
			>
				Change Build Team
			</Button>
		</>
	)
}

export function TransferClaimModal({ claimId }: { claimId: string }) {
	const router = useRouter()
	const [transferClaimAction, isPending] = useFormAction(transferClaim)
	const [newOwner, setNewOwner] = useState<string | null>(null)

	return (
		<>
			<UserSelect label="New Owner" onChange={(u) => setNewOwner(u?.id || null)} />
			<Button
				mt="md"
				fullWidth
				color="red"
				leftSection={<IconTransfer size={14} />}
				loading={isPending}
				disabled={!newOwner}
				onClick={() =>
					openConfirmModal({
						title: 'Transfer Progress Area',
						centered: true,
						confirmProps: { color: 'red' },
						children: <Text size="sm">Are you sure you want to transfer this progress area?</Text>,
						labels: { confirm: 'Transfer', cancel: 'Cancel' },
						onConfirm: async () => {
							if (!newOwner) return
							try {
								await transferClaimAction({ id: claimId, newOwnerId: newOwner })
								modals.closeAll()
								router.refresh()
							} catch (e) {
								showNotification({
									title: 'Error',
									message: e instanceof Error ? e.message : 'Failed to transfer progress area',
									color: 'red',
								})
							}
						},
					})
				}
			>
				Transfer Progress Area
			</Button>
		</>
	)
}
