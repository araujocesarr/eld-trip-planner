import { useState } from 'react'
import TripForm from './components/TripForm'
import MapView from './components/MapView'
import LogSheetList from './components/LogSheetList'

// Empty string = Docker (nginx proxies /api/), undefined = local dev fallback
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

export default function App() {
  const [result, setResult] = useState(null)
  const [formData, setFormData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})

  async function handleSubmit(data) {
    setLoading(true)
    setError(null)
    setFieldErrors({})
    setResult(null)
    setFormData(data)
    try {
      const resp = await fetch(`${API_URL}/api/trip/calculate/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const json = await resp.json()
      if (!resp.ok) {
        if (json.field) {
          setFieldErrors({ [json.field]: json.error })
        } else {
          setError(json.error || JSON.stringify(json))
        }
        return
      }
      setResult(json)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fafc]">
      {/* Header */}
      <header className="bg-[#1e3a5f] text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center gap-3">
          <span className="text-2xl">🚛</span>
          <div>
            <h1 className="text-xl font-bold tracking-wide">ELD Trip Planner</h1>
            <p className="text-xs text-blue-200">70hr/8-Day Property Carrier • FMCSA Compliant</p>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left column: form */}
          <div className="lg:col-span-1">
            <TripForm onSubmit={handleSubmit} loading={loading} fieldErrors={fieldErrors} />

            {error && (
              <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-sm font-semibold text-red-700 mb-1">Error</p>
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}

            {result && (
              <div className="mt-4 bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
                <h3 className="font-semibold text-[#1e3a5f] mb-3">Trip Summary</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Total Distance</span>
                    <span className="font-medium">{result.total_distance_miles.toLocaleString()} mi</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Driving Time</span>
                    <span className="font-medium">{result.total_duration_hours.toFixed(1)} hrs</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Days Required</span>
                    <span className="font-medium">{result.daily_logs.length} day{result.daily_logs.length !== 1 ? 's' : ''}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Stops</span>
                    <span className="font-medium">{result.stops.length}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right column: map + logs */}
          <div className="lg:col-span-2 space-y-6">
            {loading && (
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex items-center justify-center h-96">
                <div className="text-center">
                  <div className="inline-block animate-spin rounded-full h-10 w-10 border-4 border-[#1e3a5f] border-t-transparent mb-3" />
                  <p className="text-gray-600 font-medium">Calculating route & HOS logs…</p>
                  <p className="text-gray-400 text-sm mt-1">Geocoding locations and generating log sheets</p>
                </div>
              </div>
            )}

            {!loading && !result && (
              <div className="bg-white rounded-xl border border-dashed border-gray-300 flex items-center justify-center h-96">
                <div className="text-center text-gray-400">
                  <div className="text-5xl mb-3">🗺️</div>
                  <p className="font-medium">Enter trip details to see the route</p>
                  <p className="text-sm mt-1">Map and Driver's Daily Logs will appear here</p>
                </div>
              </div>
            )}

            {result && !loading && (
              <>
                <MapView
                  routeCoordinates={result.route_coordinates}
                  stops={result.stops}
                />
                <LogSheetList
                  dailyLogs={result.daily_logs}
                  currentLocation={formData?.current_location}
                  pickupLocation={formData?.pickup_location}
                  dropoffLocation={formData?.dropoff_location}
                />
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
