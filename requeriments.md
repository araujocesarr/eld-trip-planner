# ELD Trip Planner — Claude Code Initial Prompt

## Project Overview

Build a fullstack ELD (Electronic Logging Device) trip planner app for a technical assessment.
The app takes trip details as inputs and outputs a route map and filled Driver's Daily Log sheets.

---

## Tech Stack

### Backend

- **Framework:** Django + Django REST Framework
- **Language:** Python 3.11+
- **Key packages:** `djangorestframework`, `django-cors-headers`, `requests`
- **Deployment:** Railway (https://railway.app)
- **No database required** — all calculations are stateless (no models needed)

### Frontend

- **Framework:** React + Vite
- **Styling:** TailwindCSS
- **Map:** Leaflet.js + OpenRouteService API (free tier, no credit card)
- **Log sheets:** SVG rendered in React
- **Deployment:** Vercel (https://vercel.com)

---

## Project Structure

```
eld-trip-planner/
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── Procfile                  # For Railway: "web: gunicorn config.wsgi"
│   ├── runtime.txt               # python-3.11.0
│   ├── config/
│   │   ├── settings.py
│   │   ├── urls.py
│   │   └── wsgi.py
│   └── trip/
│       ├── views.py              # API endpoint
│       ├── urls.py
│       ├── serializers.py
│       └── hos_calculator.py     # All HOS logic here
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── vercel.json               # Vercel config
│   ├── .env.example
│   └── src/
│       ├── App.jsx
│       ├── main.jsx
│       ├── index.css
│       └── components/
│           ├── TripForm.jsx      # Input form
│           ├── MapView.jsx       # Leaflet map with route
│           ├── LogSheet.jsx      # Single SVG log sheet
│           └── LogSheetList.jsx  # Multiple log sheets
└── README.md
```

---

## Inputs

The app takes 4 inputs via a form:

| Field                | Type   | Description                                  |
| -------------------- | ------ | -------------------------------------------- |
| `current_location`   | string | Driver's current location (address or city)  |
| `pickup_location`    | string | Pickup address                               |
| `dropoff_location`   | string | Dropoff address                              |
| `current_cycle_used` | float  | Hours already used in the 8-day cycle (0–70) |

---

## Outputs

1. **Map** showing the full route with markers for:
   - Current location
   - Pickup stop (1 hour)
   - Dropoff stop (1 hour)
   - Fuel stops (every ~1,000 miles, 30 min each)
   - Rest stops (10 hours off duty)

2. **Driver's Daily Log Sheets** (one per day of the trip), each showing:
   - A 24-hour grid from midnight to midnight
   - Four status rows drawn as horizontal lines:
     - Off Duty
     - Sleeper Berth
     - Driving
     - On Duty (Not Driving)
   - Total hours per status on the right
   - Remarks section with location notes

---

## HOS Rules to Implement (70hrs/8days Property Carrier)

Implement all logic in `backend/trip/hos_calculator.py`:

```python
# Rules:
# - Max 11 hours DRIVING per shift
# - 14-hour DRIVING WINDOW from first on-duty moment (cannot drive after 14th hour)
# - 10 consecutive hours OFF DUTY required between shifts to reset 11hr and 14hr clocks
# - 30-minute break required after 8 cumulative driving hours
# - 70-hour / 8-day cycle limit (current_cycle_used is provided as input)
# - Fueling stop every 1,000 miles (30 min, counts as On Duty Not Driving)
# - 1 hour at pickup (On Duty Not Driving)
# - 1 hour at dropoff (On Duty Not Driving)
# - Property-carrying driver, no adverse driving conditions
# - No sleeper berth splits needed for this assessment
```

### Calculator Output Format

`hos_calculator.py` should return a list of day objects:

```python
[
  {
    "date": "2024-01-15",
    "segments": [
      {
        "status": "off_duty",       # off_duty | sleeper_berth | driving | on_duty_not_driving
        "start_time": "00:00",      # HH:MM (24hr)
        "end_time": "08:00",
        "location": "Chicago, IL",
        "notes": "Rest period"
      },
      ...
    ],
    "totals": {
      "off_duty": 10.0,
      "sleeper_berth": 0.0,
      "driving": 11.0,
      "on_duty_not_driving": 3.0
    },
    "remarks": ["Chicago, IL - Start", "St. Louis, MO - Fuel stop"]
  },
  ...
]
```

---

## API Endpoint

### `POST /api/trip/calculate/`

**Request body:**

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
  "total_distance_miles": 487,
  "total_duration_hours": 7.8,
  "route_coordinates": [[lat, lng], ...],
  "stops": [
    {
      "type": "pickup",
      "location": "Indianapolis, IN",
      "coordinates": [39.768, -86.158],
      "arrival": "Day 1, 10:30",
      "duration_hours": 1
    },
    ...
  ],
  "daily_logs": [ ... ]  // Array of day objects as defined above
}
```

---

## Map Implementation

Use **OpenRouteService** (free, no credit card):

- Sign up at https://openrouteservice.org/dev/#/signup
- Use the Directions API to get route geometry
- Display with **Leaflet.js** (`react-leaflet`)
- Show route as a polyline
- Add markers for each stop type with different colors:
  - 🔵 Current location
  - 🟢 Pickup
  - 🔴 Dropoff
  - ⛽ Fuel stops
  - 🛏️ Rest stops

Store the ORS API key in frontend `.env`:

```
VITE_ORS_API_KEY=your_key_here
```

---

## Log Sheet SVG Rendering

Each `LogSheet.jsx` renders one day as an SVG that mimics the official FMCSA Driver's Daily Log:

```
Structure:
- Header: Date, Driver name placeholder, Carrier placeholder
- 24-hour grid (midnight to midnight)
  - X-axis: 24 hours (each hour = ~30px wide)
  - Y-axis: 4 rows (Off Duty, Sleeper Berth, Driving, On Duty Not Driving)
  - Draw horizontal lines connecting status segments
  - Draw vertical drop lines when status changes
- Totals column on the right
- Remarks section below the grid
```

The grid should look like the official log sheet. Use SVG `<line>` and `<rect>` elements.
Reference: The FMCSA Driver's Daily Log form structure (see attached PDF for reference).

---

## Deployment Configuration

### Backend — Railway

Create these files in `/backend/`:

**`Procfile`:**

```
web: gunicorn config.wsgi --log-file -
```

**`runtime.txt`:**

```
python-3.11.0
```

**`requirements.txt`** must include:

```
django
djangorestframework
django-cors-headers
gunicorn
requests
whitenoise
```

**`config/settings.py`** environment-aware:

```python
import os
DEBUG = os.environ.get('DEBUG', 'False') == 'True'
ALLOWED_HOSTS = ['*']  # Restrict in production
CORS_ALLOW_ALL_ORIGINS = True  # Restrict to Vercel domain in production

# Static files
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'
```

Railway will auto-detect Django and set `PORT` automatically.

### Frontend — Vercel

**`vercel.json`:**

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/" }]
}
```

**`.env.production`:**

```
VITE_API_URL=https://your-railway-app.railway.app
VITE_ORS_API_KEY=your_ors_key
```

During development use `.env.local`:

```
VITE_API_URL=http://localhost:8000
VITE_ORS_API_KEY=your_ors_key
```

---

## UI/UX Guidelines

The assessment explicitly says **UI and UX can compensate for inaccuracies**. Prioritize:

- Clean, professional design with TailwindCSS
- Two-column layout on desktop: form on left, results on right
- Map should be prominent (min 400px height)
- Log sheets should look like the official FMCSA form — dark borders, clear grid
- Loading state while calculating
- Error handling for invalid locations
- Mobile responsive

Color palette suggestion:

- Primary: `#1e3a5f` (dark navy — trucking/logistics feel)
- Accent: `#f59e0b` (amber — road/caution feel)
- Background: `#f8fafc`
- Log sheet: black lines on white, like the real form

---

## Development Order

Build in this order to avoid blocking:

1. **Django project setup** — settings, CORS, basic URL routing
2. **`hos_calculator.py`** — pure Python HOS logic (no API calls, fully testable)
3. **API endpoint** — wire the calculator to a DRF view, geocode locations using ORS
4. **React project setup** — Vite, TailwindCSS, folder structure
5. **`TripForm.jsx`** — controlled form with 4 inputs
6. **`MapView.jsx`** — Leaflet map rendering route and stops
7. **`LogSheet.jsx`** — SVG log sheet for a single day
8. **`LogSheetList.jsx`** — renders multiple log sheets
9. **Integration** — connect form → API → map + log sheets
10. **Polish** — loading states, error handling, responsive design
11. **Deploy** — Railway backend first, then Vercel frontend

---

## Log Sheet Drawing Instructions (Based on FMCSA Official Format)

This section defines exactly how to render each Driver's Daily Log sheet as SVG.
Reference: FMCSA Interstate Truck Driver's Guide to Hours of Service (April 2022).

---

### Header Section

Each log sheet must include a header above the grid with these fields:

```
Row 1: [Date: MM/DD/YYYY]    [Total Miles Driving Today: XXX]    [Vehicle Numbers]
Row 2: [Name of Carrier]                                          [Driver Signature]
Row 3: [Main Office Address]                [Co-Driver Name (if any)]    [TOTAL HOURS →]
```

For the assessment, use placeholder values where real data isn't available:

- Carrier: "Trip Planner App"
- Driver Signature: "Driver"
- Vehicle Numbers: "N/A"
- Co-Driver: blank

---

### Grid Structure

The 24-hour grid is the core of the log sheet:

```
         Midnight  1  2  3  4  5  6  7  8  9  10  11  Noon  13  14  15  16  17  18  19  20  21  22  23  Midnight
         |---------|--|--|--|--|--|--|--|--|--|---|---|-----|---|---|---|---|---|---|---|---|---|---|---|
Off Duty |_________|  |  |  |  |  |  |  |  |  |   |   |     |   |   |   |   |   |   |   |   |   |   |   |
Slp Brth |_________|  |  |  |  |  |  |  |  |  |   |   |     |   |   |   |   |   |   |   |   |   |   |   |
Driving  |_________|  |  |  |  |  |  |  |  |  |   |   |     |   |   |   |   |   |   |   |   |   |   |   |
On Duty  |_________|  |  |  |  |  |  |  |  |  |   |   |     |   |   |   |   |   |   |   |   |   |   |   |
         REMARKS:
```

**SVG Dimensions:**

- Total width: 900px (or responsive %)
- Left label column: 120px
- Grid area: 720px (30px per hour × 24 hours)
- Right totals column: 60px
- Row height: 40px per status row
- Total grid height: 160px (4 rows × 40px)

**Hour markers:**

- Major tick every hour
- Label at: Midnight, 2, 4, 6, 8, 10, Noon, 14, 16, 18, 20, 22, Midnight
- Bold tick at Midnight and Noon

---

### Drawing Status Lines

This is the most important part. The official FMCSA format uses:

**Rule: Draw a HORIZONTAL line at the status row level, then a VERTICAL line dropping down to connect to the next status.**

```
Example: Driver starts Off Duty midnight to 8am, then Driving 8am to 7pm, then Off Duty 7pm to midnight

Off Duty  ════════════════╗                              ╔═══════════════
Slp Berth                 ║                              ║
Driving                   ╚══════════════════════════════╝
On Duty
          0   1   2   3   4   5   6   7   8   9  10  11  12  13  14  15  16  17  18  19  20  21  22  23
```

**SVG implementation:**

```javascript
// For each segment, draw:
// 1. Horizontal line at the status row Y position
//    from segment start_time to end_time (in pixels)
// 2. Vertical line at segment end_time
//    from current status row Y to next status row Y

const STATUS_Y = {
  off_duty: 20,           // Y center of Off Duty row
  sleeper_berth: 60,      // Y center of Sleeper Berth row
  driving: 100,           // Y center of Driving row
  on_duty_not_driving: 140 // Y center of On Duty (Not Driving) row
}

const timeToX = (timeString) => {
  // "08:30" → pixel X position
  const [hours, minutes] = timeString.split(':').map(Number)
  return GRID_LEFT + ((hours + minutes / 60) / 24) * GRID_WIDTH
}

// Draw horizontal segment line
<line
  x1={timeToX(segment.start_time)}
  x2={timeToX(segment.end_time)}
  y1={STATUS_Y[segment.status]}
  y2={STATUS_Y[segment.status]}
  stroke="black"
  strokeWidth="2"
/>

// Draw vertical connector to next segment
<line
  x1={timeToX(segment.end_time)}
  x2={timeToX(segment.end_time)}
  y1={STATUS_Y[segment.status]}
  y2={STATUS_Y[nextSegment.status]}
  stroke="black"
  strokeWidth="2"
/>
```

---

### Totals Column

On the right side of each row, display the total hours for that status:

```
Off Duty      | 10.0
Sleeper Berth |  0.0
Driving       | 11.0
On Duty (ND)  |  3.0
              ------
TOTAL         | 24.0  ← Must always equal 24.0
```

**Important:** Every day must sum to exactly 24 hours. If there are gaps, fill with Off Duty.

---

### Remarks Section

Below the grid, the Remarks section must list every location where a duty status change occurred:

```
REMARKS:
Chicago, IL — Off Duty (start of day)
Indianapolis, IN — On Duty (pickup)
Indianapolis, IN — Driving (depart pickup)
St. Louis, MO — On Duty (fuel stop)
St. Louis, MO — Driving (depart fuel)
Nashville, TN — Off Duty (rest period)
```

**Rule from FMCSA:** Every time the status line changes (drops vertically), record:

- City, State abbreviation
- Brief note about the reason (pickup, fuel, rest, etc.)

---

### Multi-Day Trips

For trips requiring multiple days:

- Generate one complete log sheet per calendar day
- Day 1 starts at the current time (not midnight)
- Each subsequent day starts at midnight
- The last day ends when the dropoff is complete
- Show day number and date in each sheet header: "Day 1 — January 15, 2024"

**Example for a 2-day trip:**

```
Day 1: Current location → drive → rest stop
       (starts at current time, ends at midnight)

Day 2: rest stop → drive → pickup → drive → dropoff → rest
       (full 24-hour day from midnight to midnight)
```

---

### Visual Style

Match the official FMCSA form aesthetics:

```css
/* Log sheet container */
background: white;
border: 2px solid black;
font-family: monospace or sans-serif;

/* Grid lines */
stroke: #999; /* Light gray for hour divisions */
stroke: black; /* Black for status lines */
stroke-width: 1px; /* Grid lines */
stroke-width: 2px; /* Status lines */

/* Status row labels */
font-size: 11px;
font-weight: bold;
text-align: right;

/* Header */
font-size: 12px;
border-bottom: 2px solid black;

/* Remarks */
font-size: 11px;
border-top: 1px solid black;
padding: 8px;
min-height: 60px;
```

**Grid tick marks:** Draw small vertical ticks every 15 minutes (every 0.25 hours) to match the real form's granularity. The real form has minute-level ticks.

---

### Complete Example

A driver starts at 6:00 AM, drives to pickup (2 hours), spends 1 hour at pickup, drives 8 hours, takes a 30-min break, drives 1 more hour, then takes 10 hours off:

```
Status segments for Day 1:
- Off Duty:          00:00 → 06:00  (6.0 hrs)
- On Duty (ND):      06:00 → 06:30  (0.5 hrs — pre-trip inspection)
- Driving:           06:30 → 08:30  (2.0 hrs — to pickup)
- On Duty (ND):      08:30 → 09:30  (1.0 hr  — pickup)
- Driving:           09:30 → 17:30  (8.0 hrs — driving)
- Off Duty:          17:30 → 18:00  (0.5 hrs — 30 min break)
- Driving:           18:00 → 19:00  (1.0 hr  — driving)
- Off Duty:          19:00 → 24:00  (5.0 hrs — rest begins)

Totals: Off Duty=11.5, Sleeper=0, Driving=11.0, On Duty ND=1.5 → Total=24.0 ✓
```

---

## Notes for Claude Code

- Keep all HOS logic in `hos_calculator.py` — pure functions, no side effects
- The calculator should be deterministic: same inputs always produce same outputs
- Geocoding (address → coordinates) should happen in the Django view using ORS Geocoding API
- Route distance/duration should come from ORS Directions API
- Do NOT use Google Maps API (requires billing)
- Do NOT use Mapbox (requires token with restrictions)
- OpenRouteService free tier: 2,000 requests/day — sufficient for assessment
- The log sheet SVG is the most impressive visual element — invest time here
- Each day must sum to exactly 24 hours across all 4 statuses
