'use client'

interface CreateItineraryModalProps {
  isOpen: boolean
  name: string
  onNameChange: (name: string) => void
  startDate: string
  endDate: string
  onStartDateChange: (value: string) => void
  onEndDateChange: (value: string) => void
  dateError: string | null
  creating: boolean
  onCreate: () => void
  onClose: () => void
}

export default function CreateItineraryModal({
  isOpen,
  name,
  onNameChange,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  dateError,
  creating,
  onCreate,
  onClose,
}: CreateItineraryModalProps) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose()
        }
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Start a new trip</h2>
        <div className="space-y-4">
          <div>
            <label htmlFor="trip-name" className="block text-sm font-medium text-gray-700 mb-2">
              Trip name
            </label>
            <input
              id="trip-name"
              type="text"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && name.trim() && !dateError) {
                  onCreate()
                }
              }}
              placeholder="e.g. Weekend in Lisbon"
              className="w-full px-4 py-2 border border-gray-400 rounded-lg focus:ring-2 focus:ring-sky-400 focus:border-sky-400 text-gray-900 bg-white"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="trip-start" className="block text-sm font-medium text-gray-700 mb-2">
                Start <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                id="trip-start"
                type="date"
                value={startDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="w-full px-3 py-2 border border-gray-400 rounded-lg focus:ring-2 focus:ring-sky-400 focus:border-sky-400 text-gray-900 bg-white"
              />
            </div>
            <div>
              <label htmlFor="trip-end" className="block text-sm font-medium text-gray-700 mb-2">
                End <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                id="trip-end"
                type="date"
                value={endDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className="w-full px-3 py-2 border border-gray-400 rounded-lg focus:ring-2 focus:ring-sky-400 focus:border-sky-400 text-gray-900 bg-white"
              />
            </div>
          </div>
          {dateError && <p className="text-sm text-red-600">{dateError}</p>}
          <div className="flex gap-3">
            <button
              onClick={onCreate}
              disabled={!name.trim() || creating || !!dateError}
              className="flex-1 bg-accent text-white py-2 px-4 rounded-full font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {creating ? 'Creating…' : 'Start trip'}
            </button>
            <button
              onClick={onClose}
              className="px-6 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
