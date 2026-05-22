import { useState } from 'react'
import LocationAutocomplete from './LocationAutocomplete'

const LOCATION_FIELDS = [
  { name: 'current_location', label: 'Current Location', placeholder: 'e.g. Chicago, IL', icon: '📍' },
  { name: 'pickup_location', label: 'Pickup Location', placeholder: 'e.g. Indianapolis, IN', icon: '📦' },
  { name: 'dropoff_location', label: 'Dropoff Location', placeholder: 'e.g. Nashville, TN', icon: '🏁' },
]

function validateLocation(value) {
  const v = value.trim()
  if (!v) return 'Required.'
  if (!/[a-zA-Z]/.test(v)) return 'Enter a valid US city name.'
  if (v.length < 3) return 'Enter a valid US city name.'
  return null
}

function validateCycle(value) {
  if (value === '' || value === null) return 'Required.'
  const n = parseFloat(value)
  if (isNaN(n)) return 'Enter a number.'
  if (n < 0 || n > 70) return 'Must be between 0 and 70.'
  return null
}

export default function TripForm({ onSubmit, loading, fieldErrors = {} }) {
  const [form, setForm] = useState({
    current_location: '',
    pickup_location: '',
    dropoff_location: '',
    current_cycle_used: '',
  })
  const [touched, setTouched] = useState({})

  function handleChange(e) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  function handleBlur(e) {
    setTouched(prev => ({ ...prev, [e.target.name]: true }))
  }

  function getError(name) {
    if (fieldErrors[name]) return fieldErrors[name]
    if (!touched[name]) return null
    if (name === 'current_cycle_used') return validateCycle(form[name])
    return validateLocation(form[name])
  }

  function handleSubmit(e) {
    e.preventDefault()
    setTouched({
      current_location: true,
      pickup_location: true,
      dropoff_location: true,
      current_cycle_used: true,
    })
    const hasErrors =
      validateLocation(form.current_location) ||
      validateLocation(form.pickup_location) ||
      validateLocation(form.dropoff_location) ||
      validateCycle(form.current_cycle_used)
    if (hasErrors) return
    onSubmit({ ...form, current_cycle_used: parseFloat(form.current_cycle_used) || 0 })
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      <h2 className="text-lg font-bold text-[#1e3a5f] mb-4 flex items-center gap-2">
        <span>🚛</span> Trip Details
      </h2>

      <form onSubmit={handleSubmit} className="space-y-4">
        {LOCATION_FIELDS.map(({ name, label, placeholder, icon }) => {
          const err = getError(name)
          return (
            <div key={name}>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                {icon} {label}
              </label>
              <LocationAutocomplete
                name={name}
                value={form[name]}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder={placeholder}
                error={!!err}
              />
              {err && <p className="text-xs text-red-500 mt-1">{err}</p>}
            </div>
          )
        })}

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
            ⏱️ Cycle Hours Used (0–70)
          </label>
          <input
            type="number"
            name="current_cycle_used"
            value={form.current_cycle_used}
            onChange={handleChange}
            onBlur={handleBlur}
            placeholder="e.g. 24.5"
            min="0"
            max="70"
            step="0.5"
            className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:border-transparent transition ${
              getError('current_cycle_used')
                ? 'border-red-400 focus:ring-red-400 bg-red-50'
                : 'border-gray-300 focus:ring-[#1e3a5f]'
            }`}
          />
          {getError('current_cycle_used')
            ? <p className="text-xs text-red-500 mt-1">{getError('current_cycle_used')}</p>
            : <p className="text-xs text-gray-400 mt-1">Hours already used in the current 8-day cycle</p>
          }
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-[#1e3a5f] hover:bg-[#162d47] disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold py-2.5 px-4 rounded-lg transition-colors text-sm flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
              Calculating…
            </>
          ) : (
            <><span>🗺️</span> Calculate Trip</>
          )}
        </button>
      </form>

      <div className="mt-4 pt-4 border-t border-gray-100">
        <p className="text-xs text-gray-400 font-medium mb-2">HOS Rules Applied:</p>
        <ul className="text-xs text-gray-400 space-y-0.5">
          <li>• 11-hr max driving / shift</li>
          <li>• 14-hr driving window</li>
          <li>• 10-hr off-duty reset</li>
          <li>• 30-min break after 8 hrs driving</li>
          <li>• 70-hr / 8-day cycle</li>
          <li>• Fuel stop every 1,000 miles</li>
        </ul>
      </div>
    </div>
  )
}
