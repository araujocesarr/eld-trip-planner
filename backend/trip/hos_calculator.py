"""
HOS (Hours of Service) Calculator for 70hr/8-day Property Carrier rules.

Rules implemented:
- Max 11 hours DRIVING per shift
- 14-hour driving WINDOW from first on-duty moment
- 10 consecutive hours OFF DUTY to reset 11hr and 14hr clocks
- 30-minute break required after 8 cumulative driving hours
- 70-hour/8-day cycle limit
- Fuel stop every 1,000 miles (30 min, On Duty Not Driving)
- 1 hour at pickup (On Duty Not Driving)
- 1 hour at dropoff (On Duty Not Driving)
"""

from datetime import datetime, timedelta, date as date_type
from math import ceil

# ── Constants ──────────────────────────────────────────────────────────────────
MAX_DRIVING_HOURS = 11.0
DRIVING_WINDOW_HOURS = 14.0
OFF_DUTY_RESET_HOURS = 10.0
BREAK_REQUIRED_AFTER_DRIVING = 8.0
BREAK_DURATION_HOURS = 0.5
MAX_CYCLE_HOURS = 70.0
FUEL_STOP_INTERVAL_MILES = 1000.0
FUEL_STOP_DURATION_HOURS = 0.5
PICKUP_DURATION_HOURS = 1.0
DROPOFF_DURATION_HOURS = 1.0
PRE_TRIP_DURATION_HOURS = 0.5
AVERAGE_SPEED_MPH = 55.0

STATUS_OFF_DUTY = "off_duty"
STATUS_SLEEPER = "sleeper_berth"
STATUS_DRIVING = "driving"
STATUS_ON_DUTY_ND = "on_duty_not_driving"


def _fmt_time(dt: datetime) -> str:
    return dt.strftime("%H:%M")


def _fmt_date(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%d")


def _hours_between(a: datetime, b: datetime) -> float:
    return (b - a).total_seconds() / 3600.0


class TripSimulator:
    def __init__(self, current_cycle_used: float, start_dt: datetime):
        self.current_time = start_dt
        self.cycle_hours_used = current_cycle_used

        # Per-shift state (resets after 10-hour off-duty rest)
        self.shift_driving_hours = 0.0
        self.shift_window_start = None  # first on-duty moment of shift (datetime or None)
        self.driving_since_break = 0.0  # resets after any off-duty/sleeper ≥ 0.5h or after mandatory break

        # Set when cycle is fully depleted and trip cannot continue
        self._trip_aborted = False

        # Output accumulator
        self._raw_segments = []  # flat list of all segments across all days

    # ── Low-level helpers ──────────────────────────────────────────────────────

    def _add_segment(self, status: str, duration_hours: float, location: str, notes: str):
        """Append a segment and advance current_time."""
        if duration_hours <= 0:
            return
        start = self.current_time
        end = start + timedelta(hours=duration_hours)
        self._raw_segments.append({
            "status": status,
            "start": start,
            "end": end,
            "location": location,
            "notes": notes,
        })
        self.current_time = end

    def _on_duty_hours_used_in_window(self) -> float:
        """Hours elapsed since shift window start (for 14-hr rule)."""
        if self.shift_window_start is None:
            return 0.0
        return _hours_between(self.shift_window_start, self.current_time)

    def _driving_hours_remaining_in_shift(self) -> float:
        return MAX_DRIVING_HOURS - self.shift_driving_hours

    def _window_hours_remaining(self) -> float:
        if self.shift_window_start is None:
            return DRIVING_WINDOW_HOURS
        elapsed = _hours_between(self.shift_window_start, self.current_time)
        return max(0.0, DRIVING_WINDOW_HOURS - elapsed)

    def _cycle_hours_remaining(self) -> float:
        return max(0.0, MAX_CYCLE_HOURS - self.cycle_hours_used)

    def _max_drivable_now(self) -> float:
        """Max hours we can drive right now before any limit is hit."""
        limits = [
            self._driving_hours_remaining_in_shift(),
            self._window_hours_remaining(),
            self._cycle_hours_remaining(),
        ]
        # Also cap by break limit
        break_limit = BREAK_REQUIRED_AFTER_DRIVING - self.driving_since_break
        limits.append(max(0.0, break_limit))
        return min(limits)

    # ── Off-duty / rest ────────────────────────────────────────────────────────

    def _take_rest(self, location: str):
        """Take a 10-hour off-duty rest, resetting shift clocks."""
        self._add_segment(STATUS_OFF_DUTY, OFF_DUTY_RESET_HOURS, location, "Rest period")
        self.shift_driving_hours = 0.0
        self.shift_window_start = None
        self.driving_since_break = 0.0

    def _take_break(self, location: str):
        """Take a 30-minute off-duty break (resets driving-since-break counter)."""
        self._add_segment(STATUS_OFF_DUTY, BREAK_DURATION_HOURS, location, "30-min break")
        self.driving_since_break = 0.0

    # ── On-duty helpers ────────────────────────────────────────────────────────

    def _start_shift_window_if_needed(self):
        if self.shift_window_start is None:
            self.shift_window_start = self.current_time

    def _do_on_duty_nd(self, duration: float, location: str, notes: str):
        self._start_shift_window_if_needed()
        self._add_segment(STATUS_ON_DUTY_ND, duration, location, notes)
        self.cycle_hours_used += duration

    # ── Drive a specific distance ──────────────────────────────────────────────

    def _drive_miles(self, miles: float, from_loc: str, to_loc: str, fuel_stops: list[str]):
        """
        Drive `miles` from from_loc toward to_loc, inserting all required
        stops (fuel, breaks, rests) along the way. fuel_stops is a list of
        location labels for each fuel stop.
        """
        miles_remaining = miles
        miles_driven_total = 0.0
        fuel_stop_idx = 0
        # Next fuel stop milestone from the start of this leg
        next_fuel_milestone = FUEL_STOP_INTERVAL_MILES
        # Safety cap: prevent infinite loop when cycle is fully exhausted
        rest_count = 0
        MAX_RESTS = 20

        while miles_remaining > 0.001:
            # Current position label based on progress through this leg
            leg_location = from_loc if miles_driven_total < miles / 2 else to_loc

            max_drive_hours = self._max_drivable_now()

            # If we can't drive at all, we need a rest or break
            if max_drive_hours <= 0.001:
                if self.driving_since_break >= BREAK_REQUIRED_AFTER_DRIVING:
                    self._take_break(leg_location)
                    continue
                # Cycle fully exhausted — rest won't restore it, abort immediately
                if self._cycle_hours_remaining() <= 0:
                    self._add_segment(STATUS_OFF_DUTY, 1.0, leg_location, "Cycle hours exhausted — trip halted")
                    self._trip_aborted = True
                    return
                rest_count += 1
                if rest_count > MAX_RESTS:
                    self._add_segment(STATUS_OFF_DUTY, 1.0, leg_location, "Cycle hours exhausted — trip halted")
                    self._trip_aborted = True
                    return
                # Shift window or driving limit exhausted — take full rest
                self._take_rest(leg_location)
                continue

            # Miles we could cover at max_drive_hours
            max_miles_this_drive = max_drive_hours * AVERAGE_SPEED_MPH

            # But we might hit a fuel stop milestone first
            miles_to_next_fuel = next_fuel_milestone - miles_driven_total
            if miles_to_next_fuel <= 0:
                miles_to_next_fuel = FUEL_STOP_INTERVAL_MILES

            drive_miles = min(miles_remaining, max_miles_this_drive, miles_to_next_fuel)
            drive_hours = drive_miles / AVERAGE_SPEED_MPH

            self._start_shift_window_if_needed()
            self._add_segment(STATUS_DRIVING, drive_hours, leg_location, f"Driving toward {to_loc}")
            self.shift_driving_hours += drive_hours
            self.driving_since_break += drive_hours
            self.cycle_hours_used += drive_hours

            miles_driven_total += drive_miles
            miles_remaining -= drive_miles
            next_fuel_milestone = FUEL_STOP_INTERVAL_MILES * (
                (miles_driven_total // FUEL_STOP_INTERVAL_MILES) + 1
            )

            # Check if we just hit a fuel stop
            if abs(miles_driven_total % FUEL_STOP_INTERVAL_MILES) < 0.5 and miles_remaining > 0.001:
                fuel_label = fuel_stops[fuel_stop_idx] if fuel_stop_idx < len(fuel_stops) else leg_location
                fuel_stop_idx += 1
                self._do_on_duty_nd(FUEL_STOP_DURATION_HOURS, fuel_label, "Fuel stop")

            # Recompute position after driving more miles, then take break if needed
            leg_location = from_loc if miles_driven_total < miles / 2 else to_loc
            if self.driving_since_break >= BREAK_REQUIRED_AFTER_DRIVING and miles_remaining > 0.001:
                self._take_break(leg_location)

    # ── Main entry point ───────────────────────────────────────────────────────

    def simulate(
        self,
        current_location: str,
        pickup_location: str,
        dropoff_location: str,
        dist_to_pickup: float,
        dist_pickup_to_dropoff: float,
        fuel_stops_leg1: list[str],
        fuel_stops_leg2: list[str],
    ):
        # Fill midnight→start with off-duty on Day 1 by rewinding to midnight
        trip_start = self.current_time
        day_start = trip_start.replace(hour=0, minute=0, second=0, microsecond=0)
        if trip_start > day_start:
            self.current_time = day_start
            initial_off = _hours_between(day_start, trip_start)
            self._add_segment(STATUS_OFF_DUTY, initial_off, current_location, "Start of day")
            # current_time is now back at trip_start

        # If cycle already exhausted, record off-duty and return immediately
        if self._cycle_hours_remaining() < PRE_TRIP_DURATION_HOURS:
            self._add_segment(STATUS_OFF_DUTY, 24.0, current_location, "Cycle hours exhausted — awaiting 34hr restart")
            self._trip_aborted = True
            return

        # Pre-trip inspection
        self._do_on_duty_nd(PRE_TRIP_DURATION_HOURS, current_location, "Pre-trip inspection")

        # Drive to pickup
        self._drive_miles(dist_to_pickup, current_location, pickup_location, fuel_stops_leg1)
        if self._trip_aborted:
            return

        # Pickup activities (1 hour)
        self._do_on_duty_nd(PICKUP_DURATION_HOURS, pickup_location, "Pickup")

        # Drive to dropoff
        self._drive_miles(dist_pickup_to_dropoff, pickup_location, dropoff_location, fuel_stops_leg2)
        if self._trip_aborted:
            return

        # Dropoff activities (1 hour)
        self._do_on_duty_nd(DROPOFF_DURATION_HOURS, dropoff_location, "Dropoff")

        # Final off-duty rest
        self._add_segment(STATUS_OFF_DUTY, OFF_DUTY_RESET_HOURS, dropoff_location, "Post-trip rest")


def _build_daily_logs(raw_segments: list[dict]) -> list[dict]:
    """Split raw datetime-stamped segments into per-calendar-day log sheets."""
    if not raw_segments:
        return []

    trip_start = raw_segments[0]["start"]
    trip_end = raw_segments[-1]["end"]

    # Collect all calendar dates covered
    dates = []
    cursor = trip_start.replace(hour=0, minute=0, second=0, microsecond=0)
    end_day = trip_end.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
    while cursor < end_day:
        dates.append(cursor.date())
        cursor += timedelta(days=1)

    daily_logs = []
    for day_date in dates:
        day_start_dt = datetime(day_date.year, day_date.month, day_date.day, 0, 0, 0)
        day_end_dt = day_start_dt + timedelta(days=1)

        day_segments = []
        prev_end_time = "00:00"
        remarks = []

        for seg in raw_segments:
            seg_start = seg["start"]
            seg_end = seg["end"]

            # Skip if entirely outside this day
            if seg_end <= day_start_dt or seg_start >= day_end_dt:
                continue

            # Clip to day boundaries
            clipped_start = max(seg_start, day_start_dt)
            clipped_end = min(seg_end, day_end_dt)

            start_str = _fmt_time(clipped_start)
            end_str = _fmt_time(clipped_end)

            # Normalize midnight end → "24:00" representation by keeping "00:00"
            # but ensure the segment covers the full span
            day_segments.append({
                "status": seg["status"],
                "start_time": start_str,
                "end_time": end_str if clipped_end < day_end_dt else "24:00",
                "location": seg["location"],
                "notes": seg["notes"],
            })

            prev_end_time = end_str

            # Remarks: record location on status change (deduplicate consecutive same entries)
            if seg_start >= day_start_dt:
                notes = seg["notes"]
                location = seg["location"]
                # Avoid "Nashville — Driving toward Nashville" when leg_location == destination
                if notes.startswith("Driving toward "):
                    dest = notes[len("Driving toward "):]
                    notes = "Driving" if dest == location else f"Driving toward {dest}"
                entry = f"{location} — {notes}"
                if not remarks or remarks[-1] != entry:
                    remarks.append(entry)

        # Fill any gap from last segment end to midnight with off-duty
        if day_segments:
            last_seg = day_segments[-1]
            if last_seg["end_time"] not in ("24:00", "00:00"):
                last_end_dt = datetime.strptime(
                    f"{day_date.isoformat()} {last_seg['end_time']}", "%Y-%m-%d %H:%M"
                )
                remaining = _hours_between(last_end_dt, day_end_dt)
                if remaining > 0.001:
                    last_loc = last_seg["location"]
                    day_segments.append({
                        "status": STATUS_OFF_DUTY,
                        "start_time": last_seg["end_time"],
                        "end_time": "24:00",
                        "location": last_loc,
                        "notes": "Off duty",
                    })

        # Fill gap from midnight to first segment with off-duty
        if day_segments and day_segments[0]["start_time"] != "00:00":
            first_start_str = day_segments[0]["start_time"]
            day_segments.insert(0, {
                "status": STATUS_OFF_DUTY,
                "start_time": "00:00",
                "end_time": first_start_str,
                "location": day_segments[0]["location"],
                "notes": "Off duty",
            })

        # Compute totals
        totals = {STATUS_OFF_DUTY: 0.0, STATUS_SLEEPER: 0.0, STATUS_DRIVING: 0.0, STATUS_ON_DUTY_ND: 0.0}
        for seg in day_segments:
            h = _seg_hours(seg)
            totals[seg["status"]] = round(totals[seg["status"]] + h, 4)

        daily_logs.append({
            "date": day_date.isoformat(),
            "segments": day_segments,
            "totals": {
                "off_duty": round(totals[STATUS_OFF_DUTY], 2),
                "sleeper_berth": round(totals[STATUS_SLEEPER], 2),
                "driving": round(totals[STATUS_DRIVING], 2),
                "on_duty_not_driving": round(totals[STATUS_ON_DUTY_ND], 2),
            },
            "remarks": remarks if remarks else ["No activity recorded"],
        })

    return daily_logs


def _seg_hours(seg: dict) -> float:
    """Convert HH:MM start/end strings to hours duration."""
    def parse(t: str) -> float:
        if t == "24:00":
            return 24.0
        h, m = map(int, t.split(":"))
        return h + m / 60.0
    return parse(seg["end_time"]) - parse(seg["start_time"])


def _generate_fuel_stop_labels(
    from_loc: str, to_loc: str, total_miles: float
) -> list[str]:
    """Generate placeholder location labels for fuel stops along a leg."""
    num_stops = int(total_miles // FUEL_STOP_INTERVAL_MILES)
    if num_stops == 0:
        return []
    labels = []
    for i in range(1, num_stops + 1):
        fraction = (i * FUEL_STOP_INTERVAL_MILES) / total_miles
        labels.append(f"Mile {int(i * FUEL_STOP_INTERVAL_MILES)} en route to {to_loc}")
    return labels


def calculate_hos(
    current_location: str,
    pickup_location: str,
    dropoff_location: str,
    dist_to_pickup_miles: float,
    dist_pickup_to_dropoff_miles: float,
    current_cycle_used: float,
    start_hour: int = 6,
) -> list[dict]:
    """
    Main public API. Returns a list of daily log dicts.
    dist_to_pickup_miles and dist_pickup_to_dropoff_miles come from ORS.
    """
    today = date_type.today()
    start_dt = datetime(today.year, today.month, today.day, start_hour, 0, 0)

    fuel_leg1 = _generate_fuel_stop_labels(current_location, pickup_location, dist_to_pickup_miles)
    fuel_leg2 = _generate_fuel_stop_labels(pickup_location, dropoff_location, dist_pickup_to_dropoff_miles)

    sim = TripSimulator(current_cycle_used=current_cycle_used, start_dt=start_dt)
    sim.simulate(
        current_location=current_location,
        pickup_location=pickup_location,
        dropoff_location=dropoff_location,
        dist_to_pickup=dist_to_pickup_miles,
        dist_pickup_to_dropoff=dist_pickup_to_dropoff_miles,
        fuel_stops_leg1=fuel_leg1,
        fuel_stops_leg2=fuel_leg2,
    )

    return _build_daily_logs(sim._raw_segments)
