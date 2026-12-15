'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import DOMPurify from 'dompurify'
import EmailBlockEditor from '@/components/admin/EmailBlockEditor'
import { wrapEmailWithLayout } from '@/lib/email-layout'
import {
  MODULE_PALETTE,
  createModule,
  modulesToHtml,
  type EmailModule,
  type EmailModuleType,
} from '@/lib/email-modules'

interface EmailModuleBuilderProps {
  modules: EmailModule[]
  onChange: (modules: EmailModule[], html: string) => void
  disabled?: boolean
  /** When false, omit the built-in live preview (parent can render its own sticky one). */
  showLivePreview?: boolean
}

function SortableRow({
  mod,
  selected,
  disabled,
  onSelect,
}: {
  mod: EmailModule
  selected: boolean
  disabled?: boolean
  onSelect: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: mod.id,
    disabled,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  }
  const label =
    mod.type === 'heading'
      ? mod.heading || 'Heading'
      : mod.type === 'button'
        ? mod.label || 'Button'
        : mod.type === 'text'
          ? 'Text'
          : mod.type === 'image'
            ? 'Image'
            : mod.type === 'divider'
              ? 'Divider'
              : 'Spacer'

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
        selected ? 'border-[#2E9EE8] bg-[#E4F4FE]' : 'border-gray-200 bg-white'
      }`}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-gray-400 hover:text-gray-700"
        aria-label="Drag to reorder"
        {...attributes}
        {...listeners}
      >
        ⋮⋮
      </button>
      <button type="button" onClick={onSelect} className="flex-1 text-left capitalize truncate">
        <span className="text-xs text-gray-500 mr-2">{mod.type}</span>
        {label}
      </button>
    </div>
  )
}

export default function EmailModuleBuilder({
  modules,
  onChange,
  disabled,
  showLivePreview = true,
}: EmailModuleBuilderProps) {
  const [selectedId, setSelectedId] = useState<string | null>(modules[0]?.id ?? null)
  const [rawMode, setRawMode] = useState(false)
  const [rawHtml, setRawHtml] = useState('')

  const selected = modules.find((m) => m.id === selectedId) ?? null

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const emit = (next: EmailModule[]) => {
    onChange(next, modulesToHtml(next))
  }

  useEffect(() => {
    if (selectedId && !modules.some((m) => m.id === selectedId)) {
      setSelectedId(modules[0]?.id ?? null)
    }
  }, [modules, selectedId])

  const previewHtml = useMemo(() => {
    const body = modulesToHtml(modules)
    return wrapEmailWithLayout(body || '<p></p>')
  }, [modules])

  const sanitized = useMemo(
    () =>
      DOMPurify.sanitize(previewHtml, {
        ALLOWED_TAGS: [
          'p',
          'br',
          'strong',
          'em',
          'a',
          'ul',
          'ol',
          'li',
          'h1',
          'h2',
          'h3',
          'div',
          'span',
          'img',
          'table',
          'tr',
          'td',
          'tbody',
          'thead',
          'th',
          'body',
          'html',
          'head',
          'meta',
          'hr',
        ],
        ALLOWED_ATTR: [
          'href',
          'src',
          'alt',
          'style',
          'width',
          'height',
          'align',
          'role',
          'cellpadding',
          'cellspacing',
          'border',
        ],
      }),
    [previewHtml]
  )

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = modules.findIndex((m) => m.id === active.id)
    const newIndex = modules.findIndex((m) => m.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    emit(arrayMove(modules, oldIndex, newIndex))
  }

  const addModule = (type: EmailModuleType) => {
    const mod = createModule(type)
    const next = [...modules, mod]
    setSelectedId(mod.id)
    emit(next)
  }

  const updateSelected = (patch: Partial<EmailModule>) => {
    if (!selected) return
    emit(modules.map((m) => (m.id === selected.id ? { ...m, ...patch } : m)))
  }

  const removeSelected = () => {
    if (!selected) return
    const next = modules.filter((m) => m.id !== selected.id)
    setSelectedId(next[0]?.id ?? null)
    emit(next)
  }

  if (rawMode) {
    return (
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <p className="text-sm text-gray-600">Raw HTML escape hatch</p>
          <button
            type="button"
            className="text-sm underline text-gray-600"
            onClick={() => {
              onChange(modules, rawHtml || modulesToHtml(modules))
              setRawMode(false)
            }}
          >
            Back to modules
          </button>
        </div>
        <textarea
          value={rawHtml || modulesToHtml(modules)}
          disabled={disabled}
          onChange={(e) => setRawHtml(e.target.value)}
          rows={16}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm"
        />
      </div>
    )
  }

  return (
    <div className="grid gap-3 lg:grid-cols-[140px_minmax(0,1fr)]">
      {/* Palette */}
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
          Modules
        </p>
        <div className="space-y-1.5">
          {MODULE_PALETTE.map((item) => (
            <button
              key={item.type}
              type="button"
              disabled={disabled}
              onClick={() => addModule(item.type)}
              className="w-full rounded-md border border-gray-200 bg-white px-2 py-2 text-left text-sm hover:border-[#2E9EE8] disabled:opacity-50"
            >
              <span className="font-medium text-gray-900">{item.label}</span>
              <span className="block text-xs text-gray-500">{item.hint}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="mt-3 text-xs underline text-gray-500"
          onClick={() => {
            setRawHtml(modulesToHtml(modules))
            setRawMode(true)
          }}
        >
          Edit HTML
        </button>
      </div>

      {/* Canvas + inspector (+ optional preview) */}
      <div className="space-y-3 min-w-0">
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
            Canvas
          </p>
          {modules.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">
              Add a module from the left to start.
            </p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={modules.map((m) => m.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-2">
                  {modules.map((mod) => (
                    <SortableRow
                      key={mod.id}
                      mod={mod}
                      selected={mod.id === selectedId}
                      disabled={disabled}
                      onSelect={() => setSelectedId(mod.id)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
            Inspector
          </p>
        {!selected ? (
          <p className="text-sm text-gray-500">Select a module to edit.</p>
        ) : (
          <div className="space-y-3 text-sm">
            <p className="font-medium capitalize text-gray-900">{selected.type}</p>
            {selected.type === 'heading' && (
              <label className="block">
                <span className="text-gray-600">Heading</span>
                <input
                  type="text"
                  value={selected.heading || ''}
                  disabled={disabled}
                  onChange={(e) => updateSelected({ heading: e.target.value })}
                  className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5"
                />
              </label>
            )}
            {selected.type === 'text' && (
              <div className="space-y-1">
                <span className="text-gray-600">Text</span>
                <EmailBlockEditor
                  key={selected.id}
                  value={selected.html || ''}
                  disabled={disabled}
                  onChange={(html) => updateSelected({ html })}
                />
              </div>
            )}
            {selected.type === 'image' && (
              <>
                <label className="block">
                  <span className="text-gray-600">Image URL</span>
                  <input
                    type="url"
                    value={selected.src || ''}
                    disabled={disabled}
                    onChange={(e) => updateSelected({ src: e.target.value })}
                    className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5"
                  />
                </label>
                <label className="block">
                  <span className="text-gray-600">Alt text</span>
                  <input
                    type="text"
                    value={selected.alt || ''}
                    disabled={disabled}
                    onChange={(e) => updateSelected({ alt: e.target.value })}
                    className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5"
                  />
                </label>
              </>
            )}
            {selected.type === 'button' && (
              <>
                <label className="block">
                  <span className="text-gray-600">Label</span>
                  <input
                    type="text"
                    value={selected.label || ''}
                    disabled={disabled}
                    onChange={(e) => updateSelected({ label: e.target.value })}
                    className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5"
                  />
                </label>
                <label className="block">
                  <span className="text-gray-600">URL</span>
                  <input
                    type="url"
                    value={selected.url || ''}
                    disabled={disabled}
                    onChange={(e) => updateSelected({ url: e.target.value })}
                    className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5"
                  />
                </label>
              </>
            )}
            {selected.type === 'spacer' && (
              <label className="block">
                <span className="text-gray-600">Height (px)</span>
                <input
                  type="number"
                  min={8}
                  max={120}
                  value={selected.height ?? 24}
                  disabled={disabled}
                  onChange={(e) =>
                    updateSelected({ height: parseInt(e.target.value, 10) || 24 })
                  }
                  className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5"
                />
              </label>
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={removeSelected}
              className="text-sm text-red-600 underline disabled:opacity-50"
            >
              Remove module
            </button>
          </div>
        )}
        </div>

        {showLivePreview ? (
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-[#FAFAFA]">
            <div className="border-b border-gray-100 bg-white px-3 py-2 text-xs text-gray-500">
              Live preview
            </div>
            <div
              className="max-h-[420px] overflow-y-auto p-3"
              dangerouslySetInnerHTML={{ __html: sanitized }}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}
