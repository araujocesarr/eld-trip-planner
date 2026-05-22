import { useEffect } from 'react'
import { MapContainer, TileLayer, Polyline, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'

// Fix Leaflet default icon issue with Vite
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

const STOP_STYLES = {
  current: { color: '#3b82f6', emoji: '📍', label: 'Current Location' },
  pickup: { color: '#22c55e', emoji: '📦', label: 'Pickup' },
  dropoff: { color: '#ef4444', emoji: '🏁', label: 'Dropoff' },
  fuel: { color: '#f59e0b', emoji: '⛽', label: 'Fuel Stop' },
  rest: { color: '#8b5cf6', emoji: '🛏️', label: 'Rest Stop' },
}

function makeIcon(type) {
  const style = STOP_STYLES[type] || STOP_STYLES.current
  return L.divIcon({
    className: '',
    html: `
      <div style="
        background:${style.color};
        border:2px solid white;
        border-radius:50%;
        width:28px;height:28px;
        display:flex;align-items:center;justify-content:center;
        font-size:14px;
        box-shadow:0 2px 6px rgba(0,0,0,0.35);
      ">${style.emoji}</div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -16],
  })
}

function FitBounds({ coords }) {
  const map = useMap()
  useEffect(() => {
    if (coords && coords.length > 0) {
      const bounds = L.latLngBounds(coords.map(c => [c[0], c[1]]))
      map.fitBounds(bounds, { padding: [40, 40] })
    }
  }, [coords, map])
  return null
}

export default function MapView({ routeCoordinates, stops }) {
  const center = routeCoordinates?.length > 0
    ? routeCoordinates[Math.floor(routeCoordinates.length / 2)]
    : [39.5, -98.35]

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
        <h2 className="font-semibold text-[#1e3a5f] flex items-center gap-2">
          <span>🗺️</span> Route Map
        </h2>
        <div className="flex gap-3 flex-wrap">
          {Object.entries(STOP_STYLES).map(([type, { emoji, label, color }]) => (
            <span key={type} className="flex items-center gap-1 text-xs text-gray-500">
              <span>{emoji}</span> {label}
            </span>
          ))}
        </div>
      </div>

      <MapContainer
        center={center}
        zoom={5}
        style={{ height: '450px', width: '100%' }}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {routeCoordinates && routeCoordinates.length > 1 && (
          <>
            <Polyline
              positions={routeCoordinates}
              pathOptions={{ color: '#1e3a5f', weight: 4, opacity: 0.8 }}
            />
            <FitBounds coords={routeCoordinates} />
          </>
        )}

        {stops?.map((stop, i) => (
          <Marker
            key={i}
            position={[stop.coordinates[0], stop.coordinates[1]]}
            icon={makeIcon(stop.type)}
          >
            <Popup>
              <div className="text-sm">
                <p className="font-semibold">{STOP_STYLES[stop.type]?.emoji} {stop.location}</p>
                <p className="text-gray-500 mt-0.5">{stop.arrival}</p>
                {stop.duration_hours > 0 && (
                  <p className="text-gray-500">Duration: {stop.duration_hours}h</p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}
