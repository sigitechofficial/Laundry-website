// node --test utilities/liveTrackingGeo.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  bearingDegrees,
  distanceTextFor,
  etaTextFor,
  lerpHeading,
  pathLengthMeters,
  remainingRoute,
  scaledEtaSeconds,
  vanSvg,
} from "./liveTrackingGeo.js";

const road = Array.from({ length: 11 }, (_, i) => ({ lat: 51.5 + i * 0.001, lng: -0.1 }));

test("only the road ahead of the van is kept", () => {
  const left = remainingRoute(road, { lat: 51.5051, lng: -0.1 });
  assert.deepEqual(left[0], { lat: 51.5051, lng: -0.1 });
  assert.equal(left[1].lat, road[6].lat);
  assert.equal(left.at(-1).lat, road[10].lat);
});

test("far off the road: the whole route stays until a new one comes", () => {
  assert.equal(remainingRoute(road, { lat: 51.505, lng: -0.11 }), road);
});

test("ETA and distance count down like the customer app", () => {
  const whole = pathLengthMeters(road);
  const eta = scaledEtaSeconds({ routeEtaSeconds: 600, routeMeters: whole, remainingMeters: whole / 2 });
  assert.equal(etaTextFor(eta), "5 min");
  assert.equal(etaTextFor(20), "1 min");
  assert.equal(etaTextFor(3900), "1 h 5 min");
  assert.equal(distanceTextFor(140), "150 yards");
  assert.equal(distanceTextFor(1609), "1 mile");
  assert.equal(distanceTextFor(3838), "2.4 miles");
});

test("the van turns the short way and points where it drives", () => {
  assert.equal(lerpHeading(350, 10, 0.5), 0);
  assert.ok(Math.abs(bearingDegrees({ lat: 51.5, lng: -0.1 }, { lat: 51.5, lng: 0 }) - 90) < 0.1);
  assert.match(vanSvg(90), /rotate\(90\)/);
});
