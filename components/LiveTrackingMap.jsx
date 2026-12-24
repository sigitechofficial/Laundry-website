"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GoogleMap, MarkerF, PolylineF } from "@react-google-maps/api";
import { Spinner } from "@heroui/react";
import Icon from "./ds/Icon";
import { useLazyGetLiveTrackingQuery } from "@/app/store/services/api";
import { decodePolyline } from "../utilities/decodePolyline";
import {
  JDC_BLUE,
  JDC_NAVY,
  animationMsFor,
  bearingDegrees,
  distanceMeters,
  distanceTextFor,
  easeInOut,
  etaTextFor,
  housePinSvg,
  lerpHeading,
  lerpLatLng,
  pathLengthMeters,
  remainingRoute,
  scaledEtaSeconds,
  svgUrl,
  validPoint,
  vanSvg,
} from "../utilities/liveTrackingGeo";
import { endedText, hidesDriver, hidesRoute, roundText } from "../utilities/driverRound";
import { useGoogleMaps } from "../utilities/GoogleMapsProvider";
import {
  getLiveTrackingDatabase,
  resolveLiveTrackingDatabaseUrl,
  signInForLiveTracking,
  ref,
  onValue,
} from "../utilities/liveTrackingFirebase";

const LONDON = { lat: 51.5074, lng: -0.1278 };
// The driver app writes at least every 15 s on a trip, so 45 s without one means it is old.
const STALE_AFTER_MS = 45_000;
// Refit the map at most this often, so it does not wobble with every fix.
const FOLLOW_EVERY_MS = 6000;
// Room for the buttons and the order card over the foot of the map.
const FIT_PADDING = { top: 72, left: 48, right: 72, bottom: 250 };
const TOKEN_REFRESH_MS = 45 * 60 * 1000;
const MAP_CONTAINER_STYLE = { width: "100%", height: "100%" };

function bannerForReason(reason) {
  switch (reason) {
    case "driver_arrived":
      return "Your driver has arrived";
    case "cancelled":
      return "This order was cancelled";
    case "on_hold":
      return "This order is on hold";
    case "delivery_failed":
      return "Delivery attempt failed — please reschedule";
    case "not_in_transit":
    default:
      return "Live tracking is available once your driver is on the way.";
  }
}

const UNAVAILABLE = "Live tracking is temporarily unavailable. Please try again in a moment.";

/** What went wrong in the customer's words; the server's own text can be technical. */
function errorText(e) {
  switch (e?.status ?? e?.originalStatus) {
    case 401:
      return "Please sign in again to track your driver.";
    case 403:
    case 404:
      return "You do not have access to track this order";
    case "FETCH_ERROR":
      return "We could not connect. Please check your internet and try again.";
    default:
      return UNAVAILABLE;
  }
}

function driverLine(leg, ended, queue) {
  if (ended) return leg === "delivery" ? "Your delivery" : "Your collection";
  if (queue?.state === "scheduled" || queue?.state === "next") {
    return leg === "delivery" ? "Bringing your laundry" : "Collecting your laundry";
  }
  return leg === "delivery" ? "Out for delivery" : "Out for pickup";
}

/** Google does not turn picture markers, so the van is drawn already turned. */
function vanIcon(heading) {
  if (typeof window === "undefined" || !window.google?.maps) return undefined;
  return {
    url: svgUrl(vanSvg(heading)),
    scaledSize: new window.google.maps.Size(68, 68),
    anchor: new window.google.maps.Point(34, 34),
  };
}

function houseIcon() {
  if (typeof window === "undefined" || !window.google?.maps) return undefined;
  return {
    url: svgUrl(housePinSvg()),
    scaledSize: new window.google.maps.Size(40, 52),
    anchor: new window.google.maps.Point(20, 49),
  };
}

/** Glides the van from its last place to each new fix instead of jumping there. */
function useGlide(fix) {
  const [shown, setShown] = useState(null);
  const shownRef = useRef(null);
  const lastFixAtRef = useRef(null);

  useEffect(() => {
    const put = (next) => {
      shownRef.current = next;
      setShown(next);
    };
    // Taken away: the old van does not stay behind, nor glide from there to the next fix.
    if (!fix) {
      put(null);
      return undefined;
    }
    const from = shownRef.current;
    const now = performance.now();
    const sinceLast = lastFixAtRef.current == null ? 1000 : now - lastFixAtRef.current;
    lastFixAtRef.current = now;
    const moved = from ? distanceMeters(from, fix) : Infinity;
    // Keep the last direction while standing still.
    const heading =
      fix.heading ?? (from && moved >= 5 ? bearingDegrees(from, fix) : from?.heading ?? 0);
    const end = { lat: fix.lat, lng: fix.lng, heading };
    if (!from || moved > 1500 || moved < 0.5) {
      put(end);
      return undefined;
    }
    const duration = animationMsFor(sinceLast);
    let frame = requestAnimationFrame(function step(time) {
      const t = Math.min(1, Math.max(0, (time - now) / duration));
      const eased = easeInOut(t);
      put({
        ...lerpLatLng(from, fix, eased),
        heading: lerpHeading(from.heading, heading, Math.min(1, eased * 1.6)),
      });
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [fix]);

  return shown;
}

export default function LiveTrackingMap({ bookingId, orderTrackId, onClose }) {
  const { isLoaded: mapsReady, loadError: mapsError } = useGoogleMaps();
  const [fetchLiveTracking] = useLazyGetLiveTrackingQuery();
  const mapRef = useRef(null);
  const unsubsRef = useRef([]);
  const staleTimerRef = useRef(null);
  const tokenTimerRef = useRef(null);
  const followAgentRef = useRef(true);
  const lastLocationAtRef = useRef(null);
  const tripOverRef = useRef(false);
  // Goes up on every close and restart, so a start still waiting for an answer knows it is over.
  const runRef = useRef(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [leg, setLeg] = useState("");
  const [agentName, setAgentName] = useState("Your driver");
  const [route, setRoute] = useState(null);
  const [banner, setBanner] = useState("Connecting to live tracking…");
  const [isStale, setIsStale] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [destination, setDestination] = useState(null);
  const [agentPos, setAgentPos] = useState(null);
  // Stops before this one (backend utils/driverRound.js); null from servers without it.
  const [queue, setQueue] = useState(null);
  // Set once the trip ends while the map is open.
  const [closeReason, setCloseReason] = useState(null);
  const lastFollowAtRef = useRef(0);
  const lastFitVanRef = useRef(null);

  const updateStatusBanner = useCallback(
    (nextActive, nextEnabled, nextLeg, nextStale, preserve) => {
      if (!nextActive && !nextEnabled) {
        if (
          preserve &&
          (preserve.includes("arrived") ||
            preserve.includes("ended") ||
            preserve.includes("is available once") ||
            preserve.includes("cancelled") ||
            preserve.includes("on hold") ||
            preserve.includes("failed"))
        ) {
          return preserve;
        }
        return "Live tracking ended";
      }
      if (nextStale) return "Waiting for driver location…";
      if (nextLeg === "delivery") {
        return "Driver is on the way with your laundry";
      }
      return "Driver is on the way to collect your laundry";
    },
    []
  );

  const checkStale = useCallback(() => {
    const last = lastLocationAtRef.current;
    const stale =
      !last || Date.now() - last.getTime() > STALE_AFTER_MS
        ? Boolean(isEnabled || isActive)
        : false;
    setIsStale(stale);
    setBanner((prev) =>
      updateStatusBanner(isActive, isEnabled, leg, stale, prev)
    );
  }, [isActive, isEnabled, leg, updateStatusBanner]);

  // The timer outlives the render it started in: it always asks the newest check.
  const checkStaleRef = useRef(checkStale);
  useEffect(() => {
    checkStaleRef.current = checkStale;
  }, [checkStale]);

  const applyLocation = useCallback((raw) => {
    const point = validPoint(raw);
    if (!point) return;
    const heading = raw?.heading == null ? NaN : Number(raw.heading);
    setAgentPos({ ...point, heading: heading >= 0 ? heading : null });
    const updatedAt = Number(raw?.updatedAt);
    lastLocationAtRef.current = Number.isFinite(updatedAt)
      ? new Date(updatedAt)
      : new Date();
  }, []);

  const applyRoute = useCallback((raw) => {
    const points = raw?.encodedPolyline ? decodePolyline(String(raw.encodedPolyline)) : [];
    setRoute((prev) => ({
      etaText: raw?.etaText ? String(raw.etaText) : "",
      distanceText: raw?.distanceText ? String(raw.distanceText) : "",
      etaSeconds: Number(raw?.etaSeconds) || 0,
      // The ETA belongs to the distance sent with it, so it is scaled against that.
      meters: Number(raw?.distanceMeters) || pathLengthMeters(points),
      points: points.length > 1 ? points : prev?.points ?? [],
    }));
  }, []);

  const ended = !loading && !isActive && !isEnabled;
  // Not this customer's turn, or the trip is over: no van, no road, no ETA.
  const driverHidden = ended || hidesDriver(queue);
  // The next customer may watch the van; the road and its ETA lead to another door.
  const routeHidden = driverHidden || hidesRoute(queue);
  const glided = useGlide(agentPos);
  const van = driverHidden ? null : glided;
  const ahead = useMemo(
    () => (!routeHidden && route?.points.length > 1 ? remainingRoute(route.points, van) : []),
    [route, van, routeHidden]
  );

  /** Van and address both in view; close to the address, zoomed in on the van. */
  const fitBounds = useCallback(() => {
    const map = mapRef.current;
    if (!map || !window.google?.maps) return;
    const shownPos = driverHidden ? null : agentPos;
    lastFollowAtRef.current = Date.now();
    lastFitVanRef.current = shownPos;
    if (shownPos && destination && distanceMeters(shownPos, destination) >= 120) {
      const bounds = new window.google.maps.LatLngBounds();
      bounds.extend(shownPos);
      bounds.extend(destination);
      map.fitBounds(bounds, FIT_PADDING);
      return;
    }
    const target = shownPos || destination;
    if (target) {
      map.setZoom(shownPos && destination ? 17 : 15);
      map.panTo(target);
      // The order card covers the foot of the map: keep the van above it.
      map.panBy(0, 80);
    }
  }, [agentPos, destination, driverHidden]);

  const recenterOnAgent = useCallback(() => {
    followAgentRef.current = true;
    fitBounds();
  }, [fitBounds]);

  const cleanupListeners = useCallback(() => {
    runRef.current += 1;
    unsubsRef.current.forEach((fn) => {
      try {
        fn();
      } catch (_) {}
    });
    unsubsRef.current = [];
    if (staleTimerRef.current) {
      clearInterval(staleTimerRef.current);
      staleTimerRef.current = null;
    }
    if (tokenTimerRef.current) {
      clearInterval(tokenTimerRef.current);
      tokenTimerRef.current = null;
    }
  }, []);

  const subscribeRtdb = useCallback(
    (databaseURL, rtdbPath) => {
      const db = getLiveTrackingDatabase(databaseURL);
      const root = ref(db, rtdbPath);

      const locationRef = ref(db, `${rtdbPath}/location`);
      const metaRef = ref(db, `${rtdbPath}/meta`);
      const routeRef = ref(db, `${rtdbPath}/route`);
      // Firebase stops listening for good once it refuses a read.
      // After the trip that is expected (the session is cleared), and the card says how it ended.
      const refused = () => {
        if (!tripOverRef.current) setError(UNAVAILABLE);
      };

      unsubsRef.current.push(
        onValue(locationRef, (snap) => {
          const val = snap.val();
          if (val && typeof val === "object") applyLocation(val);
          else {
            lastLocationAtRef.current = null;
            setAgentPos(null);
          }
        }, refused)
      );
      unsubsRef.current.push(
        onValue(metaRef, (snap) => {
          const val = snap.val();
          if (!val || typeof val !== "object") return;
          const nextActive = val.active === true;
          tripOverRef.current = !nextActive;
          setIsActive(nextActive);
          setIsEnabled(nextActive);
          setQueue(val.queue ?? null);
          // Also when it ended just before the map was opened.
          setCloseReason(nextActive ? null : val.closeReason ?? null);
          if (val.leg) setLeg(String(val.leg));
          if (val.agent?.name) setAgentName(String(val.agent.name));
          const dest = validPoint(val.destination);
          if (dest) setDestination(dest);
        }, refused)
      );
      unsubsRef.current.push(
        onValue(routeRef, (snap) => {
          const val = snap.val();
          // Taken away when another stop comes first.
          if (val && typeof val === "object") applyRoute(val);
          else setRoute(null);
        }, refused)
      );
      void root;
    },
    [applyLocation, applyRoute]
  );

  const refreshToken = useCallback(async () => {
    try {
      const result = await fetchLiveTracking(bookingId).unwrap();
      const data = result?.data ?? result;
      const token = data?.firebaseAuthToken;
      if (token) await signInForLiveTracking(token);
    } catch (_) {}
  }, [bookingId, fetchLiveTracking]);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError("");
    cleanupListeners();
    const run = runRef.current;
    try {
      const result = await fetchLiveTracking(bookingId).unwrap();
      if (run !== runRef.current) return;
      const data = result?.data ?? result;
      if (!data || typeof data !== "object") {
        throw new Error("Invalid tracking payload");
      }

      setIsEnabled(data.enabled === true);
      setIsActive(data.active === true);
      setLeg(data.leg ? String(data.leg) : "");
      setQueue(data.queue ?? null);

      const dest = validPoint(data.destination);
      if (dest) setDestination(dest);

      if (data.agent?.name) setAgentName(String(data.agent.name));
      else setAgentName("Your driver");

      if (data.location) applyLocation(data.location);
      if (data.route) applyRoute(data.route);

      const reason = data.reason ? String(data.reason) : null;
      const token = data.firebaseAuthToken
        ? String(data.firebaseAuthToken)
        : null;
      const databaseURL = resolveLiveTrackingDatabaseUrl(data);
      const rtdbPath = data.rtdbPath ? String(data.rtdbPath) : null;

      const canSubscribe =
        Boolean(token) &&
        Boolean(databaseURL) &&
        Boolean(rtdbPath) &&
        (data.enabled === true ||
          data.active === true ||
          reason === "driver_arrived");

      if (!canSubscribe) {
        setBanner(bannerForReason(reason));
        return;
      }

      await signInForLiveTracking(token);
      if (run !== runRef.current) return;
      setBanner(
        updateStatusBanner(
          data.active === true,
          data.enabled === true,
          data.leg ? String(data.leg) : "",
          false,
          null
        )
      );
      subscribeRtdb(databaseURL, rtdbPath);

      tokenTimerRef.current = setInterval(() => {
        void refreshToken();
      }, TOKEN_REFRESH_MS);

      staleTimerRef.current = setInterval(() => checkStaleRef.current(), 5000);
    } catch (e) {
      if (run === runRef.current) setError(errorText(e));
    } finally {
      if (run === runRef.current) setLoading(false);
    }
  }, [
    bookingId,
    fetchLiveTracking,
    cleanupListeners,
    applyLocation,
    applyRoute,
    subscribeRtdb,
    refreshToken,
    updateStatusBanner,
  ]);

  useEffect(() => {
    if (!bookingId) return;
    void bootstrap();
    return () => cleanupListeners();
  }, [bookingId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!agentPos || !followAgentRef.current || !mapRef.current) return;
    // Just found, or somewhere else entirely: show it now, not at the next refit.
    const seen = lastFitVanRef.current;
    const jumped = !seen || distanceMeters(seen, agentPos) > 1500;
    if (!jumped && Date.now() - lastFollowAtRef.current < FOLLOW_EVERY_MS) return;
    fitBounds();
  }, [agentPos, fitBounds]);

  // Their turn came, or went: from the house to the van and back.
  useEffect(() => {
    if (followAgentRef.current) fitBounds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driverHidden]);

  useEffect(() => {
    checkStale();
  }, [agentPos, checkStale]);

  // The map loads while the first position is still on its way: fit what is known by then,
  // not what was known when loading began, or the van stays hidden behind the order card.
  const fitBoundsRef = useRef(fitBounds);
  useEffect(() => {
    fitBoundsRef.current = fitBounds;
  }, [fitBounds]);

  const onMapLoad = useCallback((map) => {
    mapRef.current = map;
    // Slight delay so markers exist before fit
    setTimeout(() => fitBoundsRef.current(), 200);
  }, []);

  const initialCenter = useMemo(
    () => agentPos || destination || LONDON,
    // Only for first paint — GoogleMap ignores later center changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Counts down as the van moves; older driver apps send only the texts.
  let etaText = routeHidden ? "" : route?.etaText ?? "";
  let distanceText = routeHidden ? "" : route?.distanceText ?? "";
  if (route?.etaSeconds > 0 && route.meters > 0 && van && ahead.length > 1) {
    const left = pathLengthMeters(ahead);
    etaText = etaTextFor(
      scaledEtaSeconds({
        routeEtaSeconds: route.etaSeconds,
        routeMeters: route.meters,
        remainingMeters: left,
      })
    );
    distanceText = distanceTextFor(left);
  }
  const etaLine = [etaText && `ETA ${etaText}`, distanceText]
    .filter(Boolean)
    .join(" · ");

  // Before their turn the card says where they are in the driver's round instead.
  const told = ended || (queue?.state === "scheduled" && agentPos) ? null : roundText(queue);

  // Whole steps of 3 degrees: smooth to look at, without a new picture every frame.
  const vanHeading = van ? (Math.round(van.heading / 3) * 3) % 360 : 0;
  const agentIcon = useMemo(
    () => (mapsReady ? vanIcon(vanHeading) : undefined),
    [mapsReady, vanHeading]
  );
  const pinIcon = useMemo(() => (mapsReady ? houseIcon() : undefined), [mapsReady]);

  if (loading || (!mapsReady && !mapsError)) {
    return (
      <div className="w-full h-[70vh] min-h-[420px] flex items-center justify-center bg-white">
        <Spinner />
      </div>
    );
  }

  if (error || mapsError) {
    return (
      <div className="w-full h-[70vh] min-h-[420px] flex flex-col items-center justify-center px-8 text-center bg-white">
        <Icon name="arrowsOut" size={48} className="text-gray-300 mb-4" />
        <h4 className="font-youth font-bold text-xl text-gray-900">
          Tracking unavailable
        </h4>
        <p className="font-sf text-sm text-gray-500 mt-2 max-w-sm">{error || "The map could not load. Please try again."}</p>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="mt-6 text-theme-blue font-sf font-semibold underline"
          >
            Close
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative w-full h-[75vh] min-h-[480px] bg-white">
      <GoogleMap
        mapContainerStyle={MAP_CONTAINER_STYLE}
        center={initialCenter}
        zoom={14}
        onLoad={onMapLoad}
        onDragStart={() => {
          followAgentRef.current = false;
        }}
        options={{
          disableDefaultUI: true,
          zoomControl: false,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          clickableIcons: false,
        }}
      >
        {destination ? (
          <MarkerF
            position={destination}
            title={leg === "delivery" ? "Delivery address" : "Pickup address"}
            icon={pinIcon}
            options={{ zIndex: 1 }}
          />
        ) : null}
        {van ? (
          <MarkerF
            position={{ lat: van.lat, lng: van.lng }}
            title={agentName}
            icon={agentIcon}
            options={{ zIndex: 3 }}
          />
        ) : null}
        {ahead.length > 1 ? (
          <>
            <PolylineF
              path={ahead}
              options={{ strokeColor: JDC_NAVY, strokeOpacity: 1, strokeWeight: 9, zIndex: 1 }}
            />
            <PolylineF
              path={ahead}
              options={{ strokeColor: JDC_BLUE, strokeOpacity: 1, strokeWeight: 6, zIndex: 2 }}
            />
          </>
        ) : null}
      </GoogleMap>

      <div className="absolute right-4 bottom-[248px] flex flex-col gap-2.5 z-10">
        <button
          type="button"
          onClick={recenterOnAgent}
          className="w-11 h-11 rounded-xl bg-white shadow flex items-center justify-center text-theme-blue"
          aria-label="Recenter on driver"
        >
          <Icon name="gpsFix" size={22} />
        </button>
        <button
          type="button"
          onClick={fitBounds}
          className="w-11 h-11 rounded-xl bg-white shadow flex items-center justify-center text-theme-blue"
          aria-label="Fit route"
        >
          <Icon name="arrowsOut" size={22} />
        </button>
      </div>

      <div className="absolute left-0 right-0 bottom-0 z-10 bg-white rounded-t-[20px] shadow-[0_-4px_16px_rgba(0,0,0,0.1)] px-5 pt-4 pb-7">
        <div className="w-10 h-1 rounded bg-gray-200 mx-auto mb-3.5" />
        <h4 className="font-youth font-bold text-lg text-gray-900">
          Order #{orderTrackId || bookingId}
        </h4>
        <div className="flex items-center gap-2 mt-1.5">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              told ? "bg-[#0278FE]" : isStale && !ended ? "bg-amber-500" : "bg-emerald-500"
            }`}
          />
          <p className="font-sf text-sm text-gray-900 font-medium">{told ? told.title : ended && closeReason ? endedText(closeReason) : banner}</p>
        </div>
        {told ? (
          <div className="mt-2.5">
            {told.time ? (
              <p className="font-sf font-semibold text-[15px] text-[#0278FE]">{told.time}</p>
            ) : null}
            <p className="font-sf text-[13px] text-gray-500 mt-1">{told.note}</p>
          </div>
        ) : null}
        {etaLine ? (
          <p className="font-sf font-semibold text-[15px] text-[#0278FE] mt-2.5">
            {etaLine}
          </p>
        ) : null}
        <div className="mt-3 rounded-xl border border-gray-200 p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-theme-blue/10 flex items-center justify-center text-theme-blue font-semibold">
            {(agentName || "D").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-sf font-semibold text-[15px] text-gray-900 truncate">
              {agentName || "Your driver"}
            </p>
            <p className="font-sf text-[13px] text-gray-500">
              {driverLine(leg, ended, queue)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
