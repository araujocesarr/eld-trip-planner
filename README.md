# ELD Trip Planner

A full-stack ELD (Electronic Logging Device) trip planner that calculates FMCSA-compliant Hours of Service logs and renders an interactive route map.

## Features

- **HOS Calculation** — 70hr/8-day Property Carrier rules fully implemented
- **Interactive Map** — Leaflet.js with OpenRouteService routing
- **Driver's Daily Logs** — SVG log sheets matching official FMCSA format
- **Fallback geocoding** — Works out-of-the-box for 50+ major US cities without an API key

## Stack

| Layer | Tech |
|-------|------|
| Backend | Django 4.2 + Django REST Framework |
| Frontend | React 18 + Vite + TailwindCSS |
| Map | Leaflet.js + react-leaflet |
| Routing API | OpenRouteService (free tier) |
| Deploy | Railway (backend) + Vercel (frontend) |

---

## Quick Start (Local Development)

### 1. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Optional: add your ORS API key for real geocoding + routing
export ORS_API_KEY=your_key_here

python manage.py runserver
# → http://localhost:8000
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env.local
# Edit .env.local: set VITE_ORS_API_KEY if you have one

npm install
npm run dev
# → http://localhost:5173
```

### Get an ORS API Key (free, no credit card)

1. Sign up at https://openrouteservice.org/dev/#/signup
2. Copy your API key from the dashboard
3. Set it in both:
   - `backend`: `export ORS_API_KEY=your_key`
   - `frontend/.env.local`: `VITE_ORS_API_KEY=your_key`

> **Without an ORS key:** The app still works using built-in coordinates for 50+ US cities and straight-line Haversine distances. Real routing requires the key.

---

## API

### `POST /api/trip/calculate/`

**Request:**
```json
{
  "current_location": "Chicago, IL",
  "pickup_location": "Indianapolis, IN",
  "dropoff_location": "Nashville, TN",
  "current_cycle_used": 24.5
}
```

**Response:**
```json
{
  "total_distance_miles": 416.3,
  "total_duration_hours": 7.57,
  "route_coordinates": [[41.87, -87.62], ...],
  "stops": [...],
  "daily_logs": [
    {
      "date": "2024-01-15",
      "segments": [
        { "status": "off_duty", "start_time": "00:00", "end_time": "06:00", ... }
      ],
      "totals": { "off_duty": 13.9, "sleeper_berth": 0.0, "driving": 7.6, "on_duty_not_driving": 2.5 },
      "remarks": ["Chicago, IL — Start of day", ...]
    }
  ]
}
```

---

## HOS Rules Implemented

| Rule | Value |
|------|-------|
| Max driving per shift | 11 hours |
| Driving window (from first on-duty) | 14 hours |
| Off-duty rest to reset clocks | 10 consecutive hours |
| Break required after cumulative driving | 30 min after 8 hours |
| Cycle limit | 70 hours / 8 days |
| Fuel stop interval | Every 1,000 miles (30 min each) |
| Pickup / Dropoff time | 1 hour each (On Duty Not Driving) |

---

## Deployment

### Backend → Railway

1. Create a new project at https://railway.app
2. Connect your GitHub repo, set root to `/backend`
3. Add environment variable: `ORS_API_KEY=your_key`
4. Railway auto-detects Django via `Procfile`

### Frontend → Vercel

1. Import repo at https://vercel.com
2. Set root directory to `frontend`
3. Add environment variables:
   - `VITE_API_URL=https://your-app.railway.app`
   - `VITE_ORS_API_KEY=your_key`

---

## Project Structure

```
├── backend/
│   ├── config/          # Django settings, urls, wsgi
│   ├── trip/
│   │   ├── hos_calculator.py   # All HOS logic (pure functions)
│   │   ├── views.py            # API endpoint + geocoding
│   │   ├── serializers.py
│   │   └── urls.py
│   ├── requirements.txt
│   ├── Procfile
│   └── runtime.txt
└── frontend/
    └── src/
        ├── App.jsx
        └── components/
            ├── TripForm.jsx       # 4-field input form
            ├── MapView.jsx        # Leaflet map
            ├── LogSheet.jsx       # SVG FMCSA log sheet
            └── LogSheetList.jsx   # Multi-day tabs
```
