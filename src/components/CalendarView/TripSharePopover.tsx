'use client'

import { useCallback, useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import type { BoardDirectoryStatus, Itinerary } from '@/types/database'
import PublicBoardDirectoryBar, { STATUS_BADGE } from '@/components/PublicBoardDirectoryBar'
import { PlansIcon } from './icons'
import { focusRing, iconButton, primaryButton, secondaryButton } from './styles'

type CloseFn = () => void

/**
 * A trigger plus its panel. Desktop shows a right-aligned popover; phones get a
 * bottom sheet so the panel never leaves the screen.
 */
function TripPopover({
  open,
  onOpenChange,
  label,
  panelClassName,
  renderTrigger,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  label: string
  panelClassName: string
  renderTrigger: (props: {
    ref: RefObject<HTMLButtonElement | null>
    'aria-expanded': boolean
    'aria-controls': string
    onClick: () => void
  }) => ReactNode
  children: (close: CloseFn) => ReactNode
}) {
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange

  const close = useCallback(() => {
    onOpenChangeRef.current(false)
    triggerRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!open) return
    panelRef.current?.focus({ preventScroll: true })
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return
      onOpenChangeRef.current(false)
      // Wait for the browser's own focus change so focus can return here.
      window.setTimeout(() => {
        const active = document.activeElement
        if (!active || active === document.body) triggerRef.current?.focus({ preventScroll: true })
      }, 0)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, close])

  return (
    <div
      ref={rootRef}
      className={open ? 'relative z-50 md:static' : ''}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null
        if (open && next && !event.currentTarget.contains(next)) onOpenChange(false)
      }}
    >
      {renderTrigger({
        ref: triggerRef,
        'aria-expanded': open,
        'aria-controls': id,
        onClick: () => (open ? close() : onOpenChange(true)),
      })}
      {open && (
        <>
          <div className="fixed inset-0 bg-[color:var(--bg-scrim)] md:hidden" aria-hidden onClick={close} />
          <div
            id={id}
            ref={panelRef}
            role="group"
            aria-label={label}
            tabIndex={-1}
            className={`fixed inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto overscroll-contain rounded-t-3xl border border-[color:var(--border-default)] bg-[color:var(--bg-raised)] p-2 pb-[max(1rem,env(safe-area-inset-bottom))] text-[15px] text-[color:var(--text-primary)] shadow-soft-xl outline-none md:absolute md:inset-x-auto md:bottom-auto md:right-0 md:top-full md:mt-2 md:max-h-none md:overflow-visible md:rounded-2xl md:pb-2 ${panelClassName}`}
          >
            <div className="flex justify-center py-1.5 md:hidden" aria-hidden>
              <span className="h-1 w-10 rounded-full bg-[color:var(--border-default)]" />
            </div>
            {children(close)}
          </div>
        </>
      )}
    </div>
  )
}

const rowClass = `flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left transition-colors duration-fast hover:bg-[color:var(--surface-card-hover)] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`
const linkRow = `${rowClass} text-[color:var(--text-link)]`
const badgeClass = 'rounded-full px-2.5 py-0.5 text-xs font-medium'

function SectionHeader({ title, badge, tone }: { title: string; badge: string; tone: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 pb-2 pt-2.5">
      <h2 className="text-[15px] font-medium">{title}</h2>
      <span className={`${badgeClass} ${tone}`}>{badge}</span>
    </div>
  )
}

const infoTone = 'bg-[color:var(--status-info-bg)] text-[color:var(--status-info-fg)]'
const quietTone = 'bg-[color:var(--bg-inset)] text-secondary'

export function TripSharePopover({
  trip,
  isOwner,
  open,
  onOpenChange,
  shareUrl,
  publishing,
  onCopyLink,
  onStopSharing,
  onTogglePublish,
  onOpenCollectionSettings,
}: {
  trip: Itinerary
  isOwner: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  shareUrl: string | null
  publishing: boolean
  onCopyLink: () => void
  onStopSharing: () => void
  onTogglePublish: () => void
  onOpenCollectionSettings: () => void
}) {
  const published = !!trip.published_at
  const status: BoardDirectoryStatus = trip.directory_status || 'unlisted'
  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.unlisted

  return (
    <TripPopover
      open={open}
      onOpenChange={onOpenChange}
      label="Sharing options"
      panelClassName="md:w-[340px]"
      renderTrigger={(props) => (
        <button {...props} type="button" className={secondaryButton}>
          <PlansIcon name="share" />
          Share
        </button>
      )}
    >
      {(close) => (
        <>
          {isOwner && (
            <section aria-label="Shared link">
              <SectionHeader
                title="Shared link"
                badge={shareUrl ? 'Link on' : 'No link yet'}
                tone={shareUrl ? infoTone : quietTone}
              />
              <div className="px-2 pb-1">
                <button
                  type="button"
                  className={`${primaryButton} w-full`}
                  onClick={() => {
                    close()
                    onCopyLink()
                  }}
                >
                  <PlansIcon name="link" />
                  Copy link
                </button>
              </div>
              {shareUrl && (
                <>
                  <a href={shareUrl} target="_blank" rel="noopener noreferrer" className={linkRow} onClick={close}>
                    <PlansIcon name="external" />
                    View shared trip
                  </a>
                  <button
                    type="button"
                    className={`${rowClass} text-secondary`}
                    onClick={() => {
                      close()
                      onStopSharing()
                    }}
                  >
                    <PlansIcon name="close" />
                    Stop sharing
                  </button>
                </>
              )}
            </section>
          )}

          {isOwner && <div className="mx-3 my-1.5 h-px bg-[color:var(--border-default)]" role="separator" />}

          {(isOwner || published) && (
            <section aria-label="Public board">
              <SectionHeader
                title="Public board"
                badge={published ? badge.label : 'Not published'}
                tone={published ? badge.tone : quietTone}
              />
              {published ? (
                <>
                  {trip.public_slug && (
                    <a
                      href={`/board/${trip.public_slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={linkRow}
                      onClick={close}
                    >
                      <PlansIcon name="external" />
                      Open public board
                    </a>
                  )}
                  {status === 'approved' && (
                    <Link href="/collections" className={linkRow} onClick={close}>
                      <PlansIcon name="grid" />
                      View Collections
                    </Link>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      className={linkRow}
                      onClick={() => {
                        close()
                        onOpenCollectionSettings()
                      }}
                    >
                      <PlansIcon name="settings" />
                      Public collection settings
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  className={linkRow}
                  disabled={publishing}
                  onClick={onTogglePublish}
                >
                  <PlansIcon name="globe" />
                  {publishing ? 'Publishing…' : 'Publish as a public board'}
                </button>
              )}
            </section>
          )}
        </>
      )}
    </TripPopover>
  )
}

export function TripMoreMenu({
  open,
  onOpenChange,
  uploadingCover,
  onChangeCover,
  onDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  uploadingCover: boolean
  onChangeCover: () => void
  onDelete: () => void
}) {
  return (
    <TripPopover
      open={open}
      onOpenChange={onOpenChange}
      label="More trip options"
      panelClassName="md:w-60"
      renderTrigger={(props) => (
        <button
          {...props}
          type="button"
          aria-label="More trip options"
          className={`${iconButton} border border-[color:var(--border-default)] bg-[color:var(--surface-card)] text-[color:var(--text-primary)] hover:bg-[color:var(--surface-card-hover)]`}
        >
          <PlansIcon name="ellipsis" className={`h-5 w-5 ${uploadingCover ? 'animate-pulse' : ''}`} />
        </button>
      )}
    >
      {(close) => (
        <>
          <button
            type="button"
            disabled={uploadingCover}
            className={rowClass}
            onClick={() => {
              close()
              onChangeCover()
            }}
          >
            <PlansIcon name="image" />
            {uploadingCover ? 'Uploading cover…' : 'Change cover photo'}
          </button>
          <button
            type="button"
            className={`${rowClass} text-[color:var(--status-danger-fg)]`}
            onClick={() => {
              close()
              onDelete()
            }}
          >
            <PlansIcon name="trash" />
            Delete trip
          </button>
        </>
      )}
    </TripPopover>
  )
}

export function CollectionSettingsDialog({
  trip,
  boardUrl,
  publishing,
  onUpdated,
  onUnpublish,
  onClose,
}: {
  trip: Itinerary
  boardUrl: string | null
  publishing: boolean
  onUpdated: (patch: Partial<Itinerary>) => void
  onUnpublish: () => void
  onClose: () => void
}) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    panelRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previous?.focus({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[color:var(--bg-scrim)] sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[color:var(--bg-surface)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[color:var(--text-primary)] shadow-soft-xl outline-none sm:rounded-3xl sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-lg font-semibold">
            Public collection settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`${iconButton} -mr-2 text-secondary hover:bg-[color:var(--bg-inset)]`}
          >
            <PlansIcon name="close" className="h-5 w-5" />
          </button>
        </div>
        <PublicBoardDirectoryBar itinerary={trip} boardUrl={boardUrl} onUpdated={onUpdated} defaultOpen />
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={onUnpublish}
            disabled={publishing}
            className="min-h-11 px-1 text-sm text-secondary underline-offset-4 hover:text-[color:var(--text-primary)] hover:underline disabled:opacity-50"
          >
            {publishing ? 'Stopping…' : 'Stop sharing publicly'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
