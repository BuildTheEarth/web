import {
	createClaim as createClaimAction,
	deleteClaim as deleteClaimAction,
	getClaim,
	getPersonalClaims,
	saveClaim as saveClaimAction,
	setClaimBuilders,
} from '@/actions/claimEditor'
import { modals } from '@mantine/modals'
import { showNotification, updateNotification } from '@mantine/notifications'
import { IconCheck, IconX } from '@tabler/icons-react'
import { TerraDraw } from 'terra-draw'
import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'
import { CreateClaimModal } from './interactivity'

const DRAW_COORDINATE_PRECISION = 9

export type ClaimEditorClaim = Awaited<ReturnType<typeof getPersonalClaims>>[0]

function ensureClosedCoordinates(coords: number[][]): number[][] {
	if (!coords || coords.length === 0) return coords
	const first = coords[0]
	const last = coords[coords.length - 1]
	if (first[0] !== last[0] || first[1] !== last[1]) {
		return [...coords, [first[0], first[1]]]
	}
	return coords
}

function roundCoordinates(coords: number[][]): number[][] {
	return coords.map(([lng, lat]) => [
		Number(lng.toFixed(DRAW_COORDINATE_PRECISION)),
		Number(lat.toFixed(DRAW_COORDINATE_PRECISION)),
	])
}

function addFeatureToDraw(draw: TerraDraw, feature: any): boolean {
	const [result] = draw.addFeatures([feature])
	if (result && !result.valid) {
		console.warn('Rejecting drawing claim:', result.reason)
		return false
	}
	return true
}

interface ClaimEditorState {
	drawInstance: TerraDraw | null
	selectedClaimId: string | null
	coordinates: [number, number] | null
	claims: ClaimEditorClaim[]
	isInitialized: boolean
	allowedBuildTeamIds: string[] | null
	userId: string | null
	isAdmin: boolean
	editableBuildTeamIds: string[] | null
	isDirty: boolean
	isLoading: boolean

	setDrawInstance: (drawInstance: TerraDraw | null) => void
	setClaims: (claims: ClaimEditorClaim[]) => void
	setAllowedBuildTeamIds: (allowedBuildTeamIds: string[] | null) => void
	setUserId: (userId: string | null) => void
	setIsAdmin: (isAdmin: boolean) => void
	setEditableBuildTeamIds: (editableBuildTeamIds: string[] | null) => void
	setSelectedClaim: (
		claimId: string | null,
		opts?: { keepPosition?: boolean; fromMapClick?: boolean; feature?: any },
	) => boolean
	switchClaim: (
		claimId: string | null,
		opts?: { keepPosition?: boolean; fromMapClick?: boolean; feature?: any },
	) => Promise<boolean>
	updateClaimGeometry: (area: string[]) => void
	saveGeometry: () => Promise<void>
	updateClaimDetails: (data: {
		name?: string
		description?: string
		city?: string
		active?: boolean
		finished?: boolean
	}) => Promise<void>
	updateClaimBuilders: (builderIds: string[]) => Promise<void>
	setClaimImages: (claimId: string, images: ClaimEditorClaim['images']) => void
	createClaim: (data: {
		id: string
		area: string[]
		buildTeamId: string
		name?: string
		description?: string
		city?: string
	}) => Promise<void>
	deleteSelectedClaim: () => Promise<void>
	onShapeDrawn: (featureId: string) => void
}

export const useClaimEditorStore = create<ClaimEditorState>()(
	subscribeWithSelector((set, get) => ({
		drawInstance: null,
		selectedClaimId: null,
		coordinates: null,
		claims: [],
		isInitialized: false,
		allowedBuildTeamIds: null,
		userId: null,
		isAdmin: false,
		editableBuildTeamIds: null,
		isDirty: false,
		isLoading: false,

		setDrawInstance: (drawInstance) => set({ drawInstance }),
		setClaims: (claims) => set({ claims, isInitialized: true }),
		setAllowedBuildTeamIds: (allowedBuildTeamIds) => set({ allowedBuildTeamIds }),
		setUserId: (userId) => set({ userId }),
		setIsAdmin: (isAdmin) => set({ isAdmin }),
		setEditableBuildTeamIds: (editableBuildTeamIds) => set({ editableBuildTeamIds }),

		setSelectedClaim: (claimId, opts) => {
			const draw = get().drawInstance
			if (!draw) return false

			const prevSelectedId = get().selectedClaimId
			if (prevSelectedId && prevSelectedId !== claimId && draw.hasFeature(prevSelectedId)) {
				try {
					draw.removeFeatures([prevSelectedId])
				} catch (e) {
					console.warn(e)
				}
			}

			if (!claimId) {
				set({ selectedClaimId: null, isDirty: false, coordinates: null })
				return true
			}

			const claim = get().claims.find((c) => c.id === claimId)
			let feature = draw.hasFeature(claimId) ? draw.getSnapshotFeature(claimId) : null

			if (!feature) {
				if (opts?.feature) {
					let geom = opts.feature.geometry
					if (geom && geom.type === 'Polygon' && geom.coordinates?.[0]) {
						geom = {
							...geom,
							coordinates: [roundCoordinates(ensureClosedCoordinates(geom.coordinates[0]))],
						}
					}
					const f = {
						...opts.feature,
						id: claimId,
						geometry: geom,
						properties: {
							...opts.feature.properties,
							id: claimId,
							mode: 'polygon',
						},
					}
					addFeatureToDraw(draw, f)
					feature = draw.hasFeature(claimId) ? draw.getSnapshotFeature(claimId) : null
				} else if (claim && claim.area && claim.area.length >= 3) {
					const coords = roundCoordinates(
						ensureClosedCoordinates(claim.area.map((str: string) => str.split(', ').map(Number))),
					)
					const f = {
						id: claimId,
						type: 'Feature' as const,
						geometry: {
							type: 'Polygon' as const,
							coordinates: [coords],
						},
						properties: {
							id: claimId,
							name: claim.name,
							finished: claim.finished,
							active: claim.active,
							mode: 'polygon',
						},
					}
					addFeatureToDraw(draw, f)
					feature = draw.hasFeature(claimId) ? draw.getSnapshotFeature(claimId) : null
				}
			}

			if (!draw.hasFeature(claimId)) {
				showNotification({
					title: 'Error',
					message: 'This progress area could not be loaded into the editor.',
					color: 'red',
				})
				return false
			}

			const userId = get().userId
			const isAdmin = get().isAdmin
			const editableTeamIds = get().editableBuildTeamIds || []
			const props = (feature?.properties || {}) as Record<string, any>
			const teamId = props.buildTeamId || props.buildTeam?.id || claim?.buildTeam?.id || claim?.buildTeamId

			const isOwner =
				(userId && (props.owner?.ssoId === userId || props.owner?.id === userId)) ||
				Boolean(claim && userId && (claim.owner?.ssoId === userId || claim.owner?.id === userId)) ||
				props.new === true

			const canEdit = Boolean(isOwner) || Boolean(isAdmin) || Boolean(teamId && editableTeamIds.includes(teamId))

			if (canEdit) {
				let centerCoords: [number, number] | null = null
				if (claim?.center) {
					centerCoords = claim.center.split(', ').map(Number) as [number, number]
				} else if (props.center && typeof props.center === 'string') {
					centerCoords = props.center.split(', ').map(Number) as [number, number]
				} else if (feature?.geometry && feature.geometry.type === 'Polygon' && feature.geometry.coordinates?.[0]?.[0]) {
					const first = feature.geometry.coordinates[0][0]
					centerCoords = [first[0], first[1]]
				}

				set({
					selectedClaimId: claimId,
					isDirty: false, // Initially false when selecting
					coordinates: opts?.keepPosition ? get().coordinates : centerCoords,
				})

				if (draw.hasFeature(claimId)) {
					try {
						if (draw.getMode() !== 'select') {
							draw.setMode('select')
						}
						draw.selectFeature(claimId)
					} catch (e) {
						console.warn('Failed to select feature in TerraDraw:', e)
					}
				}
				return true
			} else {
				if (feature && draw.hasFeature(claimId)) {
					draw.removeFeatures([claimId])
				}
				showNotification({
					title: 'Permission Denied',
					message: 'You do not have permission to edit this progress area.',
					color: 'red',
				})
				return false
			}
		},

		switchClaim: async (claimId, opts) => {
			if (claimId && !get().claims.some((c) => c.id === claimId)) {
				try {
					const fetched = await getClaim(claimId)
					if (fetched) {
						// The initial claim list may have finished loading while this was fetching
						set((state) =>
							state.claims.some((c) => c.id === claimId)
								? state
								: { claims: [...state.claims, fetched as ClaimEditorClaim] },
						)
					}
				} catch (e) {
					console.warn('Failed to fetch claim:', e)
				}
			}

			const currentSelected = get().selectedClaimId
			if (claimId === currentSelected) return true

			const draw = get().drawInstance
			const currentFeature =
				draw && currentSelected && draw.hasFeature(currentSelected) ? draw.getSnapshotFeature(currentSelected) : null
			const isCurrentNew = currentFeature?.properties?.new === true

			if (!currentSelected || isCurrentNew) {
				if (
					isCurrentNew &&
					claimId !== currentSelected &&
					draw &&
					currentSelected &&
					draw.hasFeature(currentSelected)
				) {
					draw.removeFeatures([currentSelected])
				}
				return get().setSelectedClaim(claimId, opts)
			}

			if (get().isDirty) {
				return new Promise<boolean>((resolve) => {
					modals.openConfirmModal({
						title: 'Unsaved Changes',
						children:
							'You have unsaved changes to this progress area boundary. Do you want to save them before switching?',
						labels: { confirm: 'Save', cancel: 'Discard' },
						onConfirm: async () => {
							await get().saveGeometry()
							resolve(get().setSelectedClaim(claimId, opts))
						},
						onCancel: () => {
							// Discard unsaved changes by clearing feature from draw so it will reload cleanly
							if (draw && currentSelected && draw.hasFeature(currentSelected)) {
								draw.removeFeatures([currentSelected])
							}
							set({ isDirty: false })
							resolve(get().setSelectedClaim(claimId, opts))
						},
						closeOnConfirm: true,
						closeOnCancel: true,
					})
				})
			}

			return get().setSelectedClaim(claimId, opts)
		},

		updateClaimGeometry: (area: string[]) => {
			const id = get().selectedClaimId
			if (id) {
				set({ isDirty: true })
			}
		},

		saveGeometry: async () => {
			const draw = get().drawInstance
			const id = get().selectedClaimId
			if (!draw || !id || !get().isDirty) return

			if (!draw.hasFeature(id)) return
			const feature = draw.getSnapshotFeature(id)
			if (!feature) return

			const props = (feature.properties || {}) as Record<string, any>
			const area =
				feature.geometry?.type === 'Polygon'
					? feature.geometry.coordinates[0].map((c: any) => `${c[0]}, ${c[1]}`)
					: (props.area as string[]) || []

			set({ isLoading: true })
			const notifyId = showNotification({
				title: 'Saving Area',
				loading: true,
				autoClose: false,
				withCloseButton: false,
				color: 'blue',
				message: 'Saving updated progress area boundaries...',
			})

			try {
				await saveClaimAction({ id, area })

				// Update claim in store with new area
				set((state) => ({
					claims: state.claims.map((c) => (c.id === id ? { ...c, area } : c)),
					isDirty: false,
				}))

				updateNotification({
					id: notifyId,
					title: 'Area Saved',
					message: 'Progress Area boundaries have been successfully saved.',
					color: 'green',
					loading: false,
					autoClose: 2000,
					icon: <IconCheck size={18} />,
				})
			} catch (e) {
				updateNotification({
					id: notifyId,
					title: 'Error',
					message: `${e instanceof Error ? e.message : 'Failed to save progress area'}`,
					color: 'red',
					loading: false,
					autoClose: 5000,
					icon: <IconX size={18} />,
				})
			} finally {
				set({ isLoading: false })
			}
		},

		updateClaimDetails: async (data) => {
			const id = get().selectedClaimId
			const draw = get().drawInstance
			if (!id) return

			set({ isLoading: true })
			const notifyId = showNotification({
				title: 'Saving Details',
				loading: true,
				autoClose: false,
				withCloseButton: false,
				color: 'blue',
				message: 'Updating progress area information...',
			})

			try {
				await saveClaimAction({ id, ...data })

				if (draw && draw.hasFeature(id)) {
					draw.updateFeatureProperties(id, {
						...(data.name !== undefined ? { name: data.name } : {}),
						...(data.city !== undefined ? { city: data.city } : {}),
						...(data.description !== undefined ? { description: data.description } : {}),
						...(data.active !== undefined ? { active: data.active } : {}),
						...(data.finished !== undefined ? { finished: data.finished } : {}),
					})
				}

				const updatedClaims = get().claims.map((c) =>
					c.id === id
						? {
								...c,
								...(data.name !== undefined ? { name: data.name } : {}),
								...(data.city !== undefined ? { city: data.city } : {}),
								...(data.description !== undefined ? { description: data.description } : {}),
								...(data.active !== undefined ? { active: data.active } : {}),
								...(data.finished !== undefined ? { finished: data.finished } : {}),
							}
						: c,
				)
				set({ claims: updatedClaims })

				updateNotification({
					id: notifyId,
					title: 'Progress Area Updated',
					message: 'Progress Area details have been updated.',
					color: 'green',
					loading: false,
					autoClose: 2000,
					icon: <IconCheck size={18} />,
				})
			} catch (e) {
				updateNotification({
					id: notifyId,
					title: 'Error',
					message: `${e instanceof Error ? e.message : 'Failed to update progress area'}`,
					color: 'red',
					loading: false,
					autoClose: 5000,
					icon: <IconX size={18} />,
				})
			} finally {
				set({ isLoading: false })
			}
		},

		updateClaimBuilders: async (builderIds) => {
			const id = get().selectedClaimId
			if (!id) return

			try {
				const builders = await setClaimBuilders({ id, builderIds })
				set({
					claims: get().claims.map((c) =>
						c.id === id ? { ...c, builders: builders as ClaimEditorClaim['builders'] } : c,
					),
				})
				showNotification({
					title: 'Builders Updated',
					message: 'Progress Area builders have been updated.',
					color: 'green',
					icon: <IconCheck size={18} />,
				})
			} catch (e) {
				showNotification({
					title: 'Error',
					message: e instanceof Error ? e.message : 'Failed to update builders',
					color: 'red',
					icon: <IconX size={18} />,
				})
			}
		},

		setClaimImages: (claimId, images) => {
			set({ claims: get().claims.map((c) => (c.id === claimId ? { ...c, images } : c)) })
		},

		createClaim: async (data) => {
			const draw = get().drawInstance
			if (!draw) return

			set({ isLoading: true })
			const notifyId = showNotification({
				title: 'Creating Progress Area',
				loading: true,
				autoClose: false,
				withCloseButton: false,
				color: 'blue',
				message: 'Creating progress area...',
			})

			try {
				await createClaimAction(data)

				if (draw.hasFeature(data.id)) {
					draw.updateFeatureProperties(data.id, {
						new: false,
						...(data.name ? { name: data.name } : {}),
					})
				}

				const fetched = await getClaim(data.id)
				set((state) => ({
					claims: [...state.claims.filter((c) => c.id !== data.id), ...(fetched ? [fetched as ClaimEditorClaim] : [])],
					isDirty: false,
					selectedClaimId: data.id,
				}))

				if (draw.hasFeature(data.id)) {
					try {
						if (draw.getMode() !== 'select') {
							draw.setMode('select')
						}
						draw.selectFeature(data.id)
					} catch (e) {
						console.warn(e)
					}
				}

				updateNotification({
					id: notifyId,
					title: 'Progress Area Created',
					message: 'Your progress area has been created successfully.',
					color: 'green',
					loading: false,
					autoClose: 2000,
					icon: <IconCheck size={18} />,
				})
			} catch (e) {
				updateNotification({
					id: notifyId,
					title: 'Error',
					message: `${e instanceof Error ? e.message : 'Failed to create progress area'}`,
					color: 'red',
					loading: false,
					autoClose: 5000,
					icon: <IconX size={18} />,
				})
			} finally {
				set({ isLoading: false })
			}
		},

		deleteSelectedClaim: async () => {
			const draw = get().drawInstance
			const id = get().selectedClaimId
			if (!draw || !id) return

			const feature = draw.hasFeature(id) ? draw.getSnapshotFeature(id) : null
			const claim = get().claims.find((c) => c.id === id)
			const claimName = (feature?.properties?.name as string) || claim?.name || 'this progress area'

			modals.openConfirmModal({
				title: 'Delete Progress Area',
				centered: true,
				children: `Are you sure you want to delete the progress area "${claimName}"? This action cannot be undone.`,
				labels: { confirm: 'Delete', cancel: 'Cancel' },
				confirmProps: { color: 'red' },
				onConfirm: async () => {
					set({ isLoading: true })
					const notifyId = showNotification({
						title: 'Deleting Progress Area',
						loading: true,
						autoClose: false,
						withCloseButton: false,
						color: 'blue',
						message: 'Deleting progress area...',
					})

					try {
						await deleteClaimAction({ id })

						if (draw.hasFeature(id)) {
							draw.removeFeatures([id])
						}
						try {
							if (draw.getMode() !== 'select') {
								draw.setMode('select')
							}
						} catch (e) {
							console.warn('Error resetting draw mode after delete:', e)
						}
						set((state) => ({
							claims: state.claims.filter((c) => c.id !== id),
							selectedClaimId: null,
							isDirty: false,
						}))

						updateNotification({
							id: notifyId,
							title: 'Progress Area Deleted',
							message: 'The progress area has been deleted.',
							color: 'green',
							loading: false,
							autoClose: 2000,
							icon: <IconCheck size={18} />,
						})
					} catch (e) {
						updateNotification({
							id: notifyId,
							title: 'Error',
							message: `${e instanceof Error ? e.message : 'Failed to delete progress area'}`,
							color: 'red',
							loading: false,
							autoClose: 5000,
							icon: <IconX size={18} />,
						})
					} finally {
						set({ isLoading: false })
					}
				},
			})
		},

		onShapeDrawn: (drawnFeatureId: string) => {
			const draw = get().drawInstance
			if (!draw) return

			const feature = draw.hasFeature(drawnFeatureId) ? draw.getSnapshotFeature(drawnFeatureId) : null
			if (!feature || feature.geometry.type !== 'Polygon') return

			const area = feature.geometry.coordinates[0].map((c: any) => `${c[0]}, ${c[1]}`)
			draw.updateFeatureProperties(drawnFeatureId, {
				new: true,
				area,
			})

			set({ selectedClaimId: drawnFeatureId, isDirty: false })

			const modalId = 'create-claim-modal'
			let completed = false

			modals.open({
				modalId,
				title: 'Create new Progress Area',
				centered: true,
				closeOnClickOutside: false,
				closeOnEscape: true,
				children: (
					<CreateClaimModal
						allowedBuildTeamIds={get().allowedBuildTeamIds}
						onSubmit={async (formData) => {
							completed = true
							modals.close(modalId)
							await get().createClaim({
								id: drawnFeatureId,
								area,
								buildTeamId: formData.buildTeamId,
								name: formData.name,
								city: formData.city,
								description: formData.description,
							})
						}}
						onCancel={() => {
							completed = true
							modals.close(modalId)
							if (draw.hasFeature(drawnFeatureId)) {
								draw.removeFeatures([drawnFeatureId])
							}
							set({ selectedClaimId: null, isDirty: false })
							try {
								draw.setMode('select')
							} catch (e) {
								console.warn(e)
							}
							showNotification({
								title: 'Cancelled',
								message: 'Progress Area creation was cancelled.',
								color: 'yellow',
								autoClose: 2000,
							})
						}}
					/>
				),
				onClose: () => {
					if (!completed) {
						if (draw.hasFeature(drawnFeatureId)) {
							draw.removeFeatures([drawnFeatureId])
						}
						set({ selectedClaimId: null, isDirty: false })
						try {
							draw.setMode('select')
						} catch (e) {
							console.warn(e)
						}
					}
				},
			})
		},
	})),
)
