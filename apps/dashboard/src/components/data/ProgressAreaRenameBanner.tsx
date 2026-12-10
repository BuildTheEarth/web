'use client'

import { Alert, Text } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import { useEffect, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'bte_progress_area_rename_banner_dismissed'
// Key of the removed world record banner, cleaned up so it doesn't linger in localStorage
const LEGACY_STORAGE_KEY = 'bte_world_record_banner_dismissed'

const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
	listeners.add(listener)
	window.addEventListener('storage', listener)
	return () => {
		listeners.delete(listener)
		window.removeEventListener('storage', listener)
	}
}
const getSnapshot = () => localStorage.getItem(STORAGE_KEY) !== 'true'
// Hidden on the server so dismissed users don't see a flash of the banner
const getServerSnapshot = () => false

export function ProgressAreaRenameBanner() {
	const visible = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

	useEffect(() => {
		localStorage.removeItem(LEGACY_STORAGE_KEY)
	}, [])

	if (!visible) return null

	return (
		<Alert
			icon={<IconInfoCircle />}
			title="Claims are now Progress Areas"
			color="blue"
			withCloseButton
			closeButtonLabel="Dismiss"
			onClose={() => {
				localStorage.setItem(STORAGE_KEY, 'true')
				listeners.forEach((l) => l())
			}}
		>
			<Text size="sm">
				We renamed Claims to Progress Areas because they show the progress of a region and don't reserve it. Everything
				works as before and your existing links still work.
			</Text>
		</Alert>
	)
}
