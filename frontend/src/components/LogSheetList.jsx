import { useState } from 'react'
import LogSheet from './LogSheet'

export default function LogSheetList({ dailyLogs, currentLocation, pickupLocation, dropoffLocation }) {
  const [activeDay, setActiveDay] = useState(0)

  if (!dailyLogs || dailyLogs.length === 0) return null

  function formatDateShort(dateStr) {
    const d = new Date(dateStr + 'T12:00:00')
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-semibold text-[#1e3a5f] flex items-center gap-2">
          <span>📋</span> Driver's Daily Logs
          <span className="text-sm font-normal text-gray-400">({dailyLogs.length} day{dailyLogs.length !== 1 ? 's' : ''})</span>
        </h2>
        <div className="text-xs text-gray-400">
          FMCSA 49 CFR § 395.8 — Property Carrier 70hr/8-day
        </div>
      </div>

      {/* Day tabs */}
      {dailyLogs.length > 1 && (
        <div className="flex gap-1 px-4 pt-3 border-b border-gray-100 overflow-x-auto">
          {dailyLogs.map((log, i) => (
            <button
              key={i}
              onClick={() => setActiveDay(i)}
              className={`px-3 py-1.5 rounded-t text-sm font-medium whitespace-nowrap transition-colors ${
                activeDay === i
                  ? 'bg-[#1e3a5f] text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Day {i + 1} — {formatDateShort(log.date)}
            </button>
          ))}
        </div>
      )}

      {/* Active log sheet */}
      <div className="p-4">
        <LogSheet
          key={activeDay}
          dayLog={dailyLogs[activeDay]}
          dayNumber={activeDay + 1}
          currentLocation={currentLocation}
          pickupLocation={pickupLocation}
          dropoffLocation={dropoffLocation}
        />
      </div>

      {/* Totals summary for this day */}
      <div className="px-4 pb-4">
        <div className="bg-gray-50 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { key: 'off_duty', label: 'Off Duty', color: '#6b7280' },
            { key: 'sleeper_berth', label: 'Sleeper Berth', color: '#8b5cf6' },
            { key: 'driving', label: 'Driving', color: '#1e3a5f' },
            { key: 'on_duty_not_driving', label: 'On Duty (ND)', color: '#f59e0b' },
          ].map(({ key, label, color }) => (
            <div key={key} className="text-center">
              <div className="text-2xl font-bold" style={{ color }}>
                {(dailyLogs[activeDay].totals[key] || 0).toFixed(1)}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">{label}</div>
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-400 text-center mt-2">
          Total: {Object.values(dailyLogs[activeDay].totals).reduce((a, b) => a + b, 0).toFixed(1)} hrs
          {' '}(must equal 24.0)
        </p>
      </div>
    </div>
  )
}
