'use client'

import { deleteClaimImage, uploadClaimImage } from '@/actions/claimEditor'
import { UserDisplay } from '@/components/data/User'
import { BuildTeamSelect } from '@/components/input/BuildTeamSelect'
import { UserSelect } from '@/components/input/UserSelect'
import {
	ActionIcon,
	Box,
	Button,
	FileInput,
	Group,
	Image,
	Stack,
	Switch,
	Text,
	Textarea,
	TextInput,
	Title,
} from '@mantine/core'
import { modals } from '@mantine/modals'
import { showNotification } from '@mantine/notifications'
import { IconDeviceFloppy, IconEdit, IconPhoto, IconPlus, IconTrash, IconUpload, IconUsers } from '@tabler/icons-react'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { ClaimEditorClaim, useClaimEditorStore } from './store'

export function ClaimToolbar() {
	const selectedClaimId = useClaimEditorStore((s) => s.selectedClaimId)
	const isDirty = useClaimEditorStore((s) => s.isDirty)
	const claims = useClaimEditorStore((s) => s.claims)
	const drawInstance = useClaimEditorStore((s) => s.drawInstance)
	const saveGeometry = useClaimEditorStore((s) => s.saveGeometry)
	const deleteSelectedClaim = useClaimEditorStore((s) => s.deleteSelectedClaim)
	const updateClaimDetails = useClaimEditorStore((s) => s.updateClaimDetails)
	const updateClaimBuilders = useClaimEditorStore((s) => s.updateClaimBuilders)
	const setClaimImages = useClaimEditorStore((s) => s.setClaimImages)

	const selectedClaim = claims.find((c) => c.id === selectedClaimId)
	let claimName = selectedClaim?.name || 'None selected'

	if (drawInstance && selectedClaimId) {
		const feature = drawInstance.hasFeature(selectedClaimId) ? drawInstance.getSnapshotFeature(selectedClaimId) : null
		if (feature?.properties?.name) {
			claimName = (feature.properties.name as string) || claimName
		}
	}

	const openEditDetailsModal = () => {
		if (!selectedClaimId) return

		const modalId = 'edit-claim-details-modal'
		modals.open({
			modalId,
			title: 'Edit Progress Area Details',
			centered: true,
			children: (
				<EditClaimDetailsModal
					initialData={{
						name: selectedClaim?.name || '',
						description: selectedClaim?.description || '',
						city: selectedClaim?.city || '',
						active: selectedClaim?.active || false,
						finished: selectedClaim?.finished || false,
					}}
					onSave={async (data) => {
						modals.close(modalId)
						await updateClaimDetails(data)
					}}
					onCancel={() => modals.close(modalId)}
					onManageBuilders={openBuildersModal}
					onManageImages={openImagesModal}
				/>
			),
		})
	}

	const openImagesModal = () => {
		if (!selectedClaimId) return

		modals.open({
			modalId: 'edit-claim-images-modal',
			title: 'Progress Area Images',
			centered: true,
			children: (
				<ClaimImagesModal
					claimId={selectedClaimId}
					initialImages={selectedClaim?.images || []}
					onChange={(images) => setClaimImages(selectedClaimId, images)}
				/>
			),
		})
	}

	const openBuildersModal = () => {
		if (!selectedClaimId) return

		const modalId = 'edit-claim-builders-modal'
		modals.open({
			modalId,
			title: 'Progress Area Builders',
			centered: true,
			children: (
				<ClaimBuildersModal
					ownerId={selectedClaim?.owner?.id}
					initialBuilders={selectedClaim?.builders || []}
					onSave={async (ids) => {
						modals.close(modalId)
						await updateClaimBuilders(ids)
					}}
					onCancel={() => modals.close(modalId)}
				/>
			),
		})
	}

	return (
		<Group my="sm" mx="md" justify="space-between" wrap="nowrap">
			<Title order={3} lh={1} lineClamp={1}>
				{selectedClaimId ? `Editing: ${claimName || selectedClaimId.slice(0, 8)}` : 'No Progress Area Selected'}
			</Title>

			<Group gap="xs" wrap="nowrap">
				{selectedClaimId && (
					<>
						<Button
							variant="outline"
							color="blue"
							size="sm"
							onClick={openEditDetailsModal}
							leftSection={<IconEdit size={16} />}
						>
							Edit Progress Area
						</Button>
						<Button
							variant="outline"
							color="red"
							size="sm"
							onClick={deleteSelectedClaim}
							leftSection={<IconTrash size={16} />}
						>
							Delete
						</Button>
					</>
				)}
				<Button
					variant="gradient"
					gradient={{ from: 'indigo', to: 'cyan' }}
					size="sm"
					disabled={!isDirty}
					onClick={saveGeometry}
					leftSection={<IconDeviceFloppy size={16} />}
				>
					Save Area
				</Button>
			</Group>
		</Group>
	)
}

export function NewClaimButton() {
	const drawInstance = useClaimEditorStore((s) => s.drawInstance)
	const isDirty = useClaimEditorStore((s) => s.isDirty)
	const pathname = usePathname()

	return (
		<Button
			variant="gradient"
			gradient={{ from: 'indigo', to: 'cyan' }}
			disabled={isDirty || !drawInstance || pathname !== '/areas/editor'}
			fullWidth
			onClick={() => {
				const draw = useClaimEditorStore.getState().drawInstance
				if (!draw) return
				try {
					draw.setMode('polygon')
				} catch (e) {
					console.warn('Failed to enter polygon draw mode:', e)
				}
			}}
			rightSection={<IconPlus size={16} />}
		>
			Create new Progress Area
		</Button>
	)
}

export function CreateClaimModal({
	allowedBuildTeamIds,
	initialBuildTeamId,
	onSubmit,
	onCancel,
}: {
	allowedBuildTeamIds: string[] | null
	initialBuildTeamId?: string | null
	onSubmit: (data: { buildTeamId: string; name?: string; city?: string; description?: string }) => void
	onCancel: () => void
}) {
	const [buildTeamId, setBuildTeamId] = useState<string | null>(initialBuildTeamId || null)
	const [name, setName] = useState('')
	const [city, setCity] = useState('')
	const [description, setDescription] = useState('')

	return (
		<Stack gap="md">
			<BuildTeamSelect
				label="Build Team"
				required
				placeholder="Select a Build Team"
				filter={(bt) => {
					if (!allowedBuildTeamIds?.length) return Boolean(bt.allowBuilderClaim)
					return allowedBuildTeamIds.includes(bt.id)
				}}
				searchable
				value={buildTeamId}
				onChange={setBuildTeamId}
			/>
			<TextInput
				label="Progress Area Name"
				placeholder="e.g. Town Hall Plaza"
				value={name}
				onChange={(e) => setName(e.currentTarget.value)}
			/>
			<TextInput label="City" placeholder="e.g. Boston" value={city} onChange={(e) => setCity(e.currentTarget.value)} />
			<Textarea
				label="Description"
				placeholder="Optional description of the progress area..."
				minRows={3}
				maxRows={5}
				autosize
				value={description}
				onChange={(e) => setDescription(e.currentTarget.value)}
			/>
			<Group justify="flex-end" mt="md">
				<Button variant="default" onClick={onCancel}>
					Cancel
				</Button>
				<Button
					disabled={!buildTeamId}
					onClick={() =>
						onSubmit({
							buildTeamId: buildTeamId!,
							name: name.trim() || undefined,
							city: city.trim() || undefined,
							description: description.trim() || undefined,
						})
					}
					rightSection={<IconPlus size={16} />}
				>
					Create Progress Area
				</Button>
			</Group>
		</Stack>
	)
}

export function EditClaimDetailsModal({
	initialData,
	onSave,
	onCancel,
	onManageBuilders,
	onManageImages,
}: {
	initialData: {
		name: string
		description: string
		city: string
		active: boolean
		finished: boolean
	}
	onSave: (data: { name: string; description: string; city: string; active: boolean; finished: boolean }) => void
	onCancel: () => void
	onManageBuilders?: () => void
	onManageImages?: () => void
}) {
	const [name, setName] = useState(initialData.name)
	const [description, setDescription] = useState(initialData.description)
	const [city, setCity] = useState(initialData.city)
	const [active, setActive] = useState(initialData.active)
	const [finished, setFinished] = useState(initialData.finished)

	return (
		<Stack gap="md">
			<TextInput
				label="Progress Area Name"
				placeholder="Progress Area Name"
				value={name}
				onChange={(e) => setName(e.currentTarget.value)}
			/>
			<TextInput label="City" placeholder="City" value={city} onChange={(e) => setCity(e.currentTarget.value)} />
			<Textarea
				label="Description"
				placeholder="Description"
				minRows={3}
				maxRows={6}
				autosize
				value={description}
				onChange={(e) => setDescription(e.currentTarget.value)}
			/>
			<Switch
				label="Public (Active)"
				description="Make this progress area visible on the public map"
				checked={active}
				onChange={(e) => setActive(e.currentTarget.checked)}
			/>
			<Switch
				label="Finished"
				description="Mark this progress area as completed"
				checked={finished}
				onChange={(e) => setFinished(e.currentTarget.checked)}
			/>
			{onManageBuilders && (
				<Button variant="light" onClick={onManageBuilders} leftSection={<IconUsers size={16} />}>
					Manage Builders
				</Button>
			)}
			{onManageImages && (
				<Button variant="light" onClick={onManageImages} leftSection={<IconPhoto size={16} />}>
					Manage Images
				</Button>
			)}
			<Group justify="flex-end" mt="md">
				<Button variant="default" onClick={onCancel}>
					Cancel
				</Button>
				<Button
					onClick={() =>
						onSave({
							name: name.trim(),
							description: description.trim(),
							city: city.trim(),
							active,
							finished,
						})
					}
					leftSection={<IconDeviceFloppy size={16} />}
				>
					Save Details
				</Button>
			</Group>
		</Stack>
	)
}

type ClaimBuilder = { id: string; username?: string | null; minecraft?: string | null; avatar?: string | null }

export function ClaimBuildersModal({
	ownerId,
	initialBuilders,
	onSave,
	onCancel,
}: {
	ownerId?: string | null
	initialBuilders: ClaimBuilder[]
	onSave: (builderIds: string[]) => void
	onCancel: () => void
}) {
	const [builders, setBuilders] = useState<ClaimBuilder[]>(initialBuilders)

	return (
		<Stack gap="md">
			<Stack gap="xs">
				{builders.length === 0 && (
					<Text size="sm" c="dimmed">
						No builders added.
					</Text>
				)}
				{builders.map((b) => (
					<Group key={b.id} justify="space-between" wrap="nowrap">
						<UserDisplay user={{ id: b.id, username: b.username || b.minecraft, minecraft: b.minecraft }} noAnchor />
						<ActionIcon
							variant="subtle"
							color="red"
							aria-label="Remove Builder"
							onClick={() => setBuilders((prev) => prev.filter((p) => p.id !== b.id))}
						>
							<IconTrash size={16} />
						</ActionIcon>
					</Group>
				))}
			</Stack>
			<UserSelect
				label="Add Builder"
				onChange={(user, reset) => {
					if (!user) return
					if (user.id !== ownerId) {
						setBuilders((prev) => (prev.some((p) => p.id === user.id) ? prev : [...prev, user]))
					}
					reset()
				}}
			/>
			<Group justify="flex-end" mt="md">
				<Button variant="default" onClick={onCancel}>
					Cancel
				</Button>
				<Button onClick={() => onSave(builders.map((b) => b.id))} leftSection={<IconDeviceFloppy size={16} />}>
					Save Builders
				</Button>
			</Group>
		</Stack>
	)
}

type ClaimImage = ClaimEditorClaim['images'][number]

export function ClaimImagesModal({
	claimId,
	initialImages,
	onChange,
}: {
	claimId: string
	initialImages: ClaimImage[]
	onChange: (images: ClaimImage[]) => void
}) {
	const [images, setImages] = useState<ClaimImage[]>(initialImages)
	const [file, setFile] = useState<File | null>(null)
	const [loading, setLoading] = useState(false)

	const update = (next: ClaimImage[]) => {
		setImages(next)
		onChange(next)
	}

	const showError = (e: unknown) =>
		showNotification({ title: 'Error', message: e instanceof Error ? e.message : 'Something went wrong', color: 'red' })

	const upload = async () => {
		if (!file) return
		setLoading(true)
		try {
			const formData = new FormData()
			formData.set('image', file)
			const image = await uploadClaimImage(claimId, formData)
			update([...images, image])
			setFile(null)
		} catch (e) {
			showError(e)
		} finally {
			setLoading(false)
		}
	}

	const remove = async (image: ClaimImage) => {
		setLoading(true)
		try {
			await deleteClaimImage({ id: claimId, imageId: image.id })
			update(images.filter((i) => i.id !== image.id))
		} catch (e) {
			showError(e)
		} finally {
			setLoading(false)
		}
	}

	return (
		<Stack gap="md">
			<Stack gap="xs">
				{images.length === 0 && (
					<Text size="sm" c="dimmed">
						No images added.
					</Text>
				)}
				{images.map((image) => (
					<Group key={image.id} justify="space-between" wrap="nowrap">
						<Image
							src={`https://cdn.buildtheearth.net/uploads/${image.name}`}
							alt="Progress Area image"
							w={160}
							style={{ aspectRatio: `${image.width}/${image.height}` }}
						/>
						<ActionIcon
							variant="subtle"
							color="red"
							aria-label="Delete Image"
							disabled={loading}
							onClick={() => remove(image)}
						>
							<IconTrash size={16} />
						</ActionIcon>
					</Group>
				))}
			</Stack>
			<FileInput
				label="Add Image"
				placeholder="PNG, JPEG or WebP, max. 10MB"
				accept="image/png,image/jpeg,image/webp"
				value={file}
				onChange={setFile}
				clearable
			/>
			<Group justify="flex-end">
				<Button onClick={upload} loading={loading} disabled={!file} leftSection={<IconUpload size={16} />}>
					Upload Image
				</Button>
			</Group>
		</Stack>
	)
}
