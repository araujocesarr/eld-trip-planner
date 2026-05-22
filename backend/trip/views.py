import os
import requests
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from .serializers import TripRequestSerializer
from .hos_calculator import calculate_hos, FUEL_STOP_INTERVAL_MILES

ORS_BASE = "https://api.openrouteservice.org"
ORS_API_KEY = os.environ.get("ORS_API_KEY", "")

# Fallback coordinates for common US cities (used when ORS key is absent)
_CITY_COORDS = {
    "chicago": (41.8781, -87.6298), "chicago, il": (41.8781, -87.6298),
    "indianapolis": (39.7684, -86.1581), "indianapolis, in": (39.7684, -86.1581),
    "nashville": (36.1627, -86.7816), "nashville, tn": (36.1627, -86.7816),
    "new york": (40.7128, -74.0060), "new york, ny": (40.7128, -74.0060),
    "los angeles": (34.0522, -118.2437), "los angeles, ca": (34.0522, -118.2437),
    "denver": (39.7392, -104.9903), "denver, co": (39.7392, -104.9903),
    "dallas": (32.7767, -96.7970), "dallas, tx": (32.7767, -96.7970),
    "houston": (29.7604, -95.3698), "houston, tx": (29.7604, -95.3698),
    "atlanta": (33.7490, -84.3880), "atlanta, ga": (33.7490, -84.3880),
    "miami": (25.7617, -80.1918), "miami, fl": (25.7617, -80.1918),
    "phoenix": (33.4484, -112.0740), "phoenix, az": (33.4484, -112.0740),
    "seattle": (47.6062, -122.3321), "seattle, wa": (47.6062, -122.3321),
    "portland": (45.5051, -122.6750), "portland, or": (45.5051, -122.6750),
    "las vegas": (36.1699, -115.1398), "las vegas, nv": (36.1699, -115.1398),
    "kansas city": (39.0997, -94.5786), "kansas city, mo": (39.0997, -94.5786),
    "st. louis": (38.6270, -90.1994), "st. louis, mo": (38.6270, -90.1994),
    "minneapolis": (44.9778, -93.2650), "minneapolis, mn": (44.9778, -93.2650),
    "detroit": (42.3314, -83.0458), "detroit, mi": (42.3314, -83.0458),
    "cleveland": (41.4993, -81.6944), "cleveland, oh": (41.4993, -81.6944),
    "columbus": (39.9612, -82.9988), "columbus, oh": (39.9612, -82.9988),
    "memphis": (35.1495, -90.0490), "memphis, tn": (35.1495, -90.0490),
    "louisville": (38.2527, -85.7585), "louisville, ky": (38.2527, -85.7585),
    "cincinnati": (39.1031, -84.5120), "cincinnati, oh": (39.1031, -84.5120),
    "pittsburgh": (40.4406, -79.9959), "pittsburgh, pa": (40.4406, -79.9959),
    "philadelphia": (39.9526, -75.1652), "philadelphia, pa": (39.9526, -75.1652),
    "baltimore": (39.2904, -76.6122), "baltimore, md": (39.2904, -76.6122),
    "charlotte": (35.2271, -80.8431), "charlotte, nc": (35.2271, -80.8431),
    "raleigh": (35.7796, -78.6382), "raleigh, nc": (35.7796, -78.6382),
    "richmond": (37.5407, -77.4360), "richmond, va": (37.5407, -77.4360),
    "oklahoma city": (35.4676, -97.5164), "oklahoma city, ok": (35.4676, -97.5164),
    "albuquerque": (35.0853, -106.6056), "albuquerque, nm": (35.0853, -106.6056),
    "salt lake city": (40.7608, -111.8910), "salt lake city, ut": (40.7608, -111.8910),
    "boise": (43.6150, -116.2023), "boise, id": (43.6150, -116.2023),
    "sacramento": (38.5816, -121.4944), "sacramento, ca": (38.5816, -121.4944),
    "san francisco": (37.7749, -122.4194), "san francisco, ca": (37.7749, -122.4194),
    "san diego": (32.7157, -117.1611), "san diego, ca": (32.7157, -117.1611),
    "tucson": (32.2226, -110.9747), "tucson, az": (32.2226, -110.9747),
    "el paso": (31.7619, -106.4850), "el paso, tx": (31.7619, -106.4850),
    "san antonio": (29.4241, -98.4936), "san antonio, tx": (29.4241, -98.4936),
    "austin": (30.2672, -97.7431), "austin, tx": (30.2672, -97.7431),
    "fort worth": (32.7555, -97.3308), "fort worth, tx": (32.7555, -97.3308),
    "jacksonville": (30.3322, -81.6557), "jacksonville, fl": (30.3322, -81.6557),
    "tampa": (27.9506, -82.4572), "tampa, fl": (27.9506, -82.4572),
    "orlando": (28.5383, -81.3792), "orlando, fl": (28.5383, -81.3792),
    "boston": (42.3601, -71.0589), "boston, ma": (42.3601, -71.0589),
    "buffalo": (42.8864, -78.8784), "buffalo, ny": (42.8864, -78.8784),
    "albany": (42.6526, -73.7562), "albany, ny": (42.6526, -73.7562),
}


_US_BOUNDS = {"lat": (24.0, 49.5), "lng": (-125.0, -66.0)}


def _in_us(lat: float, lng: float) -> bool:
    return (
        _US_BOUNDS["lat"][0] <= lat <= _US_BOUNDS["lat"][1]
        and _US_BOUNDS["lng"][0] <= lng <= _US_BOUNDS["lng"][1]
    )


def _geocode(location: str):
    """Returns (lat, lng) or None on failure. Falls back to city lookup table."""
    # Try ORS if key is configured
    if ORS_API_KEY:
        try:
            resp = requests.get(
                f"{ORS_BASE}/geocode/search",
                params={
                    "api_key": ORS_API_KEY,
                    "text": location,
                    "size": 5,
                    "boundary.country": "USA",
                },
                timeout=10,
            )
            resp.raise_for_status()
            features = resp.json().get("features", [])
            for feature in features:
                coords = feature["geometry"]["coordinates"]  # [lng, lat]
                lat, lng = coords[1], coords[0]
                if _in_us(lat, lng):
                    return (lat, lng)
        except Exception:
            pass

    # Fallback: lookup table
    key = location.strip().lower()
    if key in _CITY_COORDS:
        return _CITY_COORDS[key]

    # Try partial match (first word)
    first_word = key.split(",")[0].strip()
    if first_word in _CITY_COORDS:
        return _CITY_COORDS[first_word]

    return None


def _get_route(coords: list):
    """
    coords: list of (lat, lng) waypoints.
    Returns dict with distance_miles, duration_hours, geometry (list of [lat,lng]).
    """
    api_key = os.environ.get("ORS_API_KEY", "")
    if not api_key:
        return None
    try:
        body = {
            "coordinates": [[lng, lat] for lat, lng in coords],
            "radiuses": [-1] * len(coords),
        }
        resp = requests.post(
            f"{ORS_BASE}/v2/directions/driving-hgv/geojson",
            json=body,
            headers={
                "Authorization": api_key,
                "Content-Type": "application/json",
            },
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
        feature = data["features"][0]
        props = feature["properties"]["summary"]
        distance_m = props["distance"]
        duration_s = props["duration"]
        geometry = feature["geometry"]["coordinates"]  # [[lng, lat], ...]
        route_coords = [[pt[1], pt[0]] for pt in geometry]
        return {
            "distance_miles": distance_m * 0.000621371,
            "duration_hours": duration_s / 3600.0,
            "route_coordinates": route_coords,
        }
    except Exception:
        return None


def _point_along_route(route_coords: list, target_miles: float) -> list:
    """Return [lat, lng] at target_miles along a polyline."""
    accumulated = 0.0
    for i in range(len(route_coords) - 1):
        a = tuple(route_coords[i])
        b = tuple(route_coords[i + 1])
        seg_miles = _haversine_miles(a, b)
        if accumulated + seg_miles >= target_miles:
            frac = (target_miles - accumulated) / seg_miles if seg_miles > 0 else 0.0
            return [a[0] + frac * (b[0] - a[0]), a[1] + frac * (b[1] - a[1])]
        accumulated += seg_miles
    return list(route_coords[-1])


def _build_stops(
    current_coords: tuple,
    pickup_coords: tuple,
    dropoff_coords: tuple,
    dist_to_pickup: float,
    dist_pickup_to_dropoff: float,
    daily_logs: list[dict],
    leg1_route: list = None,
    leg2_route: list = None,
) -> list[dict]:
    """Build the stops array for the response."""
    stops = []

    # Current location
    stops.append({
        "type": "current",
        "location": "Current Location",
        "coordinates": list(current_coords),
        "arrival": "Day 1, Start",
        "duration_hours": 0,
    })

    # Fuel stops on leg 1
    num_fuel_1 = int(dist_to_pickup // FUEL_STOP_INTERVAL_MILES)
    for i in range(1, num_fuel_1 + 1):
        mile = i * FUEL_STOP_INTERVAL_MILES
        if leg1_route:
            coords = _point_along_route(leg1_route, mile)
        else:
            frac = mile / dist_to_pickup
            coords = [
                current_coords[0] + frac * (pickup_coords[0] - current_coords[0]),
                current_coords[1] + frac * (pickup_coords[1] - current_coords[1]),
            ]
        stops.append({
            "type": "fuel",
            "location": f"Fuel Stop (mile {int(mile)})",
            "coordinates": coords,
            "arrival": f"~{round(mile / 55, 1)}h into trip",
            "duration_hours": 0.5,
        })

    # Pickup
    stops.append({
        "type": "pickup",
        "location": "Pickup Location",
        "coordinates": list(pickup_coords),
        "arrival": f"~{round(dist_to_pickup / 55, 1)}h into trip",
        "duration_hours": 1,
    })

    # Fuel stops on leg 2
    num_fuel_2 = int(dist_pickup_to_dropoff // FUEL_STOP_INTERVAL_MILES)
    for i in range(1, num_fuel_2 + 1):
        mile = i * FUEL_STOP_INTERVAL_MILES
        if leg2_route:
            coords = _point_along_route(leg2_route, mile)
        else:
            frac = mile / dist_pickup_to_dropoff
            coords = [
                pickup_coords[0] + frac * (dropoff_coords[0] - pickup_coords[0]),
                pickup_coords[1] + frac * (dropoff_coords[1] - pickup_coords[1]),
            ]
        stops.append({
            "type": "fuel",
            "location": f"Fuel Stop (mile {int(mile)})",
            "coordinates": coords,
            "arrival": f"~{round((dist_to_pickup + mile) / 55, 1)}h into trip",
            "duration_hours": 0.5,
        })

    # Rest stops from daily logs
    for day in daily_logs:
        for seg in day["segments"]:
            if seg["status"] == "off_duty" and "Rest period" in seg["notes"]:
                stops.append({
                    "type": "rest",
                    "location": seg["location"],
                    "coordinates": list(dropoff_coords),
                    "arrival": f"Day {daily_logs.index(day) + 1}, {seg['start_time']}",
                    "duration_hours": 10,
                })

    # Dropoff
    stops.append({
        "type": "dropoff",
        "location": "Dropoff Location",
        "coordinates": list(dropoff_coords),
        "arrival": f"~{round((dist_to_pickup + dist_pickup_to_dropoff) / 55, 1)}h into trip",
        "duration_hours": 1,
    })

    return stops


class TripCalculateView(APIView):
    def post(self, request):
        serializer = TripRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        current_location = data["current_location"]
        pickup_location = data["pickup_location"]
        dropoff_location = data["dropoff_location"]
        current_cycle_used = data["current_cycle_used"]

        # Geocode all three locations
        current_coords = _geocode(current_location)
        pickup_coords = _geocode(pickup_location)
        dropoff_coords = _geocode(dropoff_location)

        _hint = "Try 'City, ST' format (e.g. Chicago, IL)."
        if not current_coords:
            return Response(
                {"field": "current_location", "error": f"Location not recognized: '{current_location}'. {_hint}"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not pickup_coords:
            return Response(
                {"field": "pickup_location", "error": f"Location not recognized: '{pickup_location}'. {_hint}"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not dropoff_coords:
            return Response(
                {"field": "dropoff_location", "error": f"Location not recognized: '{dropoff_location}'. {_hint}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Get full route (current → pickup → dropoff)
        route = _get_route([current_coords, pickup_coords, dropoff_coords])

        # Get segment distances
        route_leg1 = _get_route([current_coords, pickup_coords])
        route_leg2 = _get_route([pickup_coords, dropoff_coords])

        if not route or not route_leg1 or not route_leg2:
            # Fallback: estimate distances from coordinates using Haversine
            dist_to_pickup = _haversine_miles(current_coords, pickup_coords)
            dist_pickup_to_dropoff = _haversine_miles(pickup_coords, dropoff_coords)
            total_distance = dist_to_pickup + dist_pickup_to_dropoff
            total_duration = total_distance / 55.0
            route_coords = [list(current_coords), list(pickup_coords), list(dropoff_coords)]
            leg1_route = None
            leg2_route = None
        else:
            dist_to_pickup = route_leg1["distance_miles"]
            dist_pickup_to_dropoff = route_leg2["distance_miles"]
            total_distance = route["distance_miles"]
            total_duration = route["duration_hours"]
            route_coords = route["route_coordinates"]
            leg1_route = route_leg1["route_coordinates"]
            leg2_route = route_leg2["route_coordinates"]

        # Calculate HOS logs
        daily_logs = calculate_hos(
            current_location=current_location,
            pickup_location=pickup_location,
            dropoff_location=dropoff_location,
            dist_to_pickup_miles=dist_to_pickup,
            dist_pickup_to_dropoff_miles=dist_pickup_to_dropoff,
            current_cycle_used=current_cycle_used,
        )

        stops = _build_stops(
            current_coords=current_coords,
            pickup_coords=pickup_coords,
            dropoff_coords=dropoff_coords,
            dist_to_pickup=dist_to_pickup,
            dist_pickup_to_dropoff=dist_pickup_to_dropoff,
            daily_logs=daily_logs,
            leg1_route=leg1_route,
            leg2_route=leg2_route,
        )

        return Response({
            "total_distance_miles": round(total_distance, 1),
            "total_duration_hours": round(total_duration, 2),
            "route_coordinates": route_coords,
            "stops": stops,
            "daily_logs": daily_logs,
        })


def _haversine_miles(a: tuple, b: tuple) -> float:
    """Approximate great-circle distance in miles."""
    from math import radians, sin, cos, sqrt, atan2
    R = 3958.8
    lat1, lon1 = radians(a[0]), radians(a[1])
    lat2, lon2 = radians(b[0]), radians(b[1])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    h = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    return 2 * R * atan2(sqrt(h), sqrt(1 - h))


def _city_suggestions(query: str) -> list:
    """Return up to 6 US city label strings for the given query."""
    api_key = os.environ.get("ORS_API_KEY", "")
    if api_key:
        try:
            resp = requests.get(
                f"{ORS_BASE}/geocode/autocomplete",
                params={"api_key": api_key, "text": query, "boundary.country": "USA", "size": 8},
                timeout=5,
            )
            resp.raise_for_status()
            results = []
            for f in resp.json().get("features", []):
                coords = f["geometry"]["coordinates"]
                lat, lng = coords[1], coords[0]
                if not _in_us(lat, lng):
                    continue
                props = f["properties"]
                # Keep only locality / region results (cities, not streets)
                layer = props.get("layer", "")
                if layer not in ("locality", "localadmin", "region", "county"):
                    continue
                label = props.get("label", "")
                if label:
                    results.append(label)
                if len(results) >= 6:
                    break
            return results
        except Exception:
            pass

    # Fallback: filter the hardcoded list
    q = query.strip().lower()
    return [
        city for city in sorted(_CITY_COORDS.keys())
        if q in city and "," in city  # only "City, ST" entries
    ][:6]


class CitySuggestView(APIView):
    def get(self, request):
        q = request.query_params.get("q", "").strip()
        if len(q) < 2:
            return Response([])
        return Response(_city_suggestions(q))
