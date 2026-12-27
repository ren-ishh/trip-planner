import { View } from 'react-native';
import { formatDate } from '@/utils/dateHelpers';
import { type Leg, type Segment, type TransferPoints, transferRoute, mapRoute } from '@/services/journey';
import { colors } from '@/theme/tokens';
import { ActionButton } from './ActionButton';
import { Icon, Txt, ui } from './Wayfinder';
import { openLink } from './TravelEditor';

export function TransferRoute({ segment, leg, points }: { segment: Segment; leg?: Leg; points?: TransferPoints }) {
  const route = leg ? transferRoute(segment, leg, points) : [];
  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 8 }}>
        <View style={ui.row}><Icon name="location_on" color={colors.accent} size={18} />
          <View style={ui.flex}><Txt kind="labelSm">From</Txt><Txt kind="labelLg">{segment.from.name}</Txt></View></View>
        <View style={ui.row}><Icon name="route" color={colors.onSurfaceMuted} size={18} />
          <Txt kind="bodySm">{formatDate(segment.date)} · Day {segment.day + 1}</Txt></View>
        <View style={ui.row}><Icon name="location_on" color={colors.success} size={18} />
          <View style={ui.flex}><Txt kind="labelSm">To</Txt><Txt kind="labelLg">{segment.to.name}</Txt></View></View>
      </View>
      {!!route.length && (
        <View style={{ gap: 8 }}>
          <Txt kind="titleMd">Route to follow</Txt>
          {route.map((step, index) => (
            <View key={step.label} style={[ui.line, { paddingTop: 9, gap: 4 }]}>
              <Txt kind="labelLg">{index + 1}. {step.label}</Txt>
              <Txt>{step.from} → {step.to}</Txt>
              {!!step.time && <Txt kind="bodySm">{step.time} · Verify against your ticket</Txt>}
              {!!step.url && <ActionButton secondary label={index === 0 ? 'Directions to boarding point' : 'Directions to destination'} icon="near_me" onPress={() => openLink(step.url!)} />}
            </View>
          ))}
        </View>
      )}
      {leg && <ActionButton secondary label={leg.mode === 'own_vehicle' ? 'View full road route' : 'Check route in Maps'} icon="near_me"
        onPress={() => openLink(mapRoute(segment.from, segment.to, leg.mode === 'own_vehicle' ? 'driving' : leg.mode === 'train' || leg.mode === 'bus' ? 'transit' : undefined))} />}
    </View>
  );
}
