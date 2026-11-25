import { lazy } from 'react'
import type { ComponentType, ElementType } from 'react'
import { useAppState } from '../../state/AppState'
import { ButtonLink } from '../ui/Button'
import { EmptyState } from '../ui/Layout'

/** Lazy-loads a named export, so each page is its own chunk. */
// eslint-disable-next-line react-refresh/only-export-components
export const named = <K extends string>(load: () => Promise<Record<K, ComponentType>>, key: K) => lazy(async () => ({ default: (await load())[key] }))

/** Remount account-sensitive pages when the account changes, so local form state resets. */
export function PerAccount({ page: Page }: { readonly page: ElementType }) {
  const { me, state } = useAppState()
  return <Page key={`${me?.id ?? 'none'}${state.organizerActive ? '-org' : ''}`} />
}

export function NotFound() {
  return (
    <>
      <h1 className="sr-only">Page not found</h1>
      <EmptyState icon="compass" title="Page not found" body="This page does not exist. Check the address, or head back to the home page." action={<ButtonLink to="/">Go home</ButtonLink>} />
    </>
  )
}
