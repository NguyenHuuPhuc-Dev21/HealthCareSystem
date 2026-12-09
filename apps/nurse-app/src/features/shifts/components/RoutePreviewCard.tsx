import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Navigation, MapPin } from 'lucide-react-native';
import { haversineDistanceMeters } from '@healthcare-system/shared';
import { getLastPosition, subscribeLiveLocation, type NursePosition } from '../../../lib/location';
import { formatRoute, useRoute } from '../../../lib/route';
import { tokens } from '../../../styles/tokens';

interface RoutePreviewCardProps {
  destination?: { lat: number; lng: number } | null;
  destinationLabel: string;
  onOpenExternalMaps: () => void;
}

const SVG_WIDTH = 280;
const SVG_HEIGHT = 112;
const SVG_PAD = 18;

function projectCoordsToSvg(coords: [number, number][]): string {
  if (coords.length === 0) return '';
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [lat, lng] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  const latSpan = Math.max(maxLat - minLat, 0.0005);
  const lngSpan = Math.max(maxLng - minLng, 0.0005);
  const drawW = SVG_WIDTH - SVG_PAD * 2;
  const drawH = SVG_HEIGHT - SVG_PAD * 2;

  return coords
    .map(([lat, lng]) => {
      const x = SVG_PAD + ((lng - minLng) / lngSpan) * drawW;
      const y = SVG_PAD + (1 - (lat - minLat) / latSpan) * drawH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

/**
 * Thẻ xem trước lộ trình OSRM + khoảng cách & thời gian dự kiến ngay trong app.
 */
export const RoutePreviewCard: React.FC<RoutePreviewCardProps> = ({
  destination,
  destinationLabel,
  onOpenExternalMaps,
}) => {
  const [nursePos, setNursePos] = useState<NursePosition | null>(() => getLastPosition());

  useEffect(() => {
    setNursePos(getLastPosition());
    return subscribeLiveLocation((pos) => setNursePos(pos));
  }, []);

  const validDestination =
    destination && Number.isFinite(destination.lat) && Number.isFinite(destination.lng)
      ? destination
      : null;

  const route = useRoute(
    nursePos ? { lat: nursePos.lat, lng: nursePos.lng } : null,
    validDestination,
  );

  const fallbackDistanceM = useMemo(() => {
    if (!nursePos || !validDestination) return null;
    return haversineDistanceMeters(
      nursePos.lat,
      nursePos.lng,
      validDestination.lat,
      validDestination.lng,
    );
  }, [nursePos, validDestination]);

  const pathCoords = useMemo<[number, number][]>(() => {
    if (route && route.coords.length >= 2) return route.coords;
    if (nursePos && validDestination) {
      return [
        [nursePos.lat, nursePos.lng],
        [validDestination.lat, validDestination.lng],
      ];
    }
    return [];
  }, [route, nursePos, validDestination]);

  const pointsAttr = useMemo(() => projectCoordsToSvg(pathCoords), [pathCoords]);
  const startEndPoints = useMemo(() => {
    if (!pointsAttr) return null;
    const pairs = pointsAttr.split(' ').map((p) => {
      const [x, y] = p.split(',').map(Number);
      return { x, y };
    });
    if (pairs.length < 2) return null;
    return { start: pairs[0], end: pairs[pairs.length - 1] };
  }, [pointsAttr]);

  if (!validDestination) return null;

  const summaryText = route
    ? formatRoute(route)
    : fallbackDistanceM !== null
      ? fallbackDistanceM < 1000
        ? `Khoảng ${Math.round(fallbackDistanceM)} m (đường chim bay)`
        : `Khoảng ${(fallbackDistanceM / 1000).toFixed(1).replace('.', ',')} km (đường chim bay)`
      : 'Chờ tín hiệu GPS để ước tính lộ trình & thời gian di chuyển';

  return (
    <View style={styles.wrap}>
      <View style={styles.summaryRow}>
        <MapPin size={16} color={tokens.colors.brandJade} />
        <Text style={styles.summaryText} numberOfLines={2}>
          {summaryText}
        </Text>
      </View>

      {startEndPoints ? (
        <View style={styles.svgBox}>
          <Svg width="100%" height={SVG_HEIGHT} viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}>
            <Polyline
              points={pointsAttr}
              fill="none"
              stroke={tokens.colors.brandJade}
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={route ? undefined : '6,5'}
            />
            <Circle
              cx={startEndPoints.start.x}
              cy={startEndPoints.start.y}
              r={6}
              fill={tokens.colors.info}
              stroke={tokens.colors.paper}
              strokeWidth={2}
            />
            <Circle
              cx={startEndPoints.end.x}
              cy={startEndPoints.end.y}
              r={6}
              fill={tokens.colors.alertCrimson}
              stroke={tokens.colors.paper}
              strokeWidth={2}
            />
          </Svg>
          <View style={styles.legendRow}>
            <Text style={styles.legendItem}>● Vị trí của bạn</Text>
            <Text style={styles.legendItem} numberOfLines={1}>
              ● {destinationLabel}
            </Text>
          </View>
        </View>
      ) : null}

      <TouchableOpacity
        style={styles.mapsBtn}
        onPress={onOpenExternalMaps}
        accessibilityRole="button"
        accessibilityLabel="Mở Google Maps chỉ đường"
      >
        <Navigation size={15} color={tokens.colors.brandJade} />
        <Text style={styles.mapsBtnText}>Chỉ đường chi tiết (Google Maps)</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: tokens.colors.canvas,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryText: {
    flex: 1,
    fontSize: tokens.type.body,
    fontWeight: '700',
    color: tokens.colors.inkPrimary,
  },
  svgBox: {
    backgroundColor: tokens.colors.paper,
    borderRadius: 10,
    padding: 6,
    borderWidth: 1,
    borderColor: tokens.colors.borderHairline,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 4,
    paddingBottom: 2,
  },
  legendItem: {
    fontSize: tokens.type.caption,
    color: tokens.colors.inkSecondary,
    flexShrink: 1,
  },
  mapsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: 8,
    backgroundColor: tokens.colors.paper,
    borderWidth: 1,
    borderColor: tokens.colors.brandJade,
  },
  mapsBtnText: {
    fontSize: tokens.type.caption,
    fontWeight: '700',
    color: tokens.colors.brandJade,
  },
});
