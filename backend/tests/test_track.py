import numpy as np
import pytest

from app.sim.track import build_track, gear_for_speed, rpm_for


@pytest.fixture(scope="module")
def track():
    return build_track("le-mans")


def test_profile_shape(track):
    assert track.length_m == pytest.approx(13626)
    assert track.dist[0] == 0 and track.dist[-1] == pytest.approx(track.length_m)
    assert np.all(np.diff(track.cum_time) > 0)
    assert 200 < track.ref_lap_time < 260
    assert track.speed_kph.max() < 345 and track.speed_kph.min() > 70


def test_sectors(track):
    b1, b2 = track.sector_bounds_m
    assert 0 < b1 < b2 < track.length_m
    s = track.sector_ref_times()
    assert sum(s) == pytest.approx(track.ref_lap_time)
    assert (
        track.sector_of(10) == 1 and track.sector_of(b1 + 1) == 2 and track.sector_of(b2 + 1) == 3
    )


def test_braking_zones_at_known_corners(track):
    zones = [d for d, _ in track.braking_zones]
    # Mulsanne chicane 1, chicane 2, Mulsanne corner, Indianapolis/Arnage, Ford chicanes
    for corner in (4950, 6400, 8150, 10700, 13150):
        assert min(abs(z - corner) for z in zones) < 400, corner


def test_throttle_brake_exclusive(track):
    assert np.all((track.throttle == 0) | (track.brake == 0))
    assert track.throttle.max() == 1.0 and track.brake.max() > 0.3


def test_gear_and_rpm():
    assert gear_for_speed(0) == 0
    assert gear_for_speed(80) == 1
    assert gear_for_speed(330) == 7
    gears = [gear_for_speed(v) for v in range(10, 340, 10)]
    assert gears == sorted(gears)
    assert 4000 <= rpm_for(200, gear_for_speed(200)) <= 9000
