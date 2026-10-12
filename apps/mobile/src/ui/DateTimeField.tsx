import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, View } from 'react-native';
import { formatDateTime, fromWallClock, toWallClock } from '../lib/datetime';
import { Button, Row } from './kit';
import { space, useTheme } from './theme';
import { Text } from './Text';

/**
 * Date et heure du départ. Les heures choisies sont des heures du Bénin (UTC+1), quel que soit le fuseau réglé
 * sur le téléphone : « 07:30 » signifie 07:30 à Cotonou.
 */
export function DateTimeField({ label, value, onChange, minimum }: { label: string; value: Date; onChange: (d: Date) => void; minimum?: Date }) {
  const t = useTheme();
  const wall = toWallClock(value);

  function openAndroid(mode: 'date' | 'time') {
    DateTimePickerAndroid.open({
      value: mode === 'date' ? wall.date : wall.time,
      mode,
      is24Hour: true,
      minimumDate: mode === 'date' && minimum ? toWallClock(minimum).date : undefined,
      onValueChange: (_e, picked) => {
        onChange(mode === 'date' ? fromWallClock(picked, wall.time) : fromWallClock(wall.date, picked));
      },
    });
  }

  return (
    <View style={{ gap: space.sm }} accessibilityLabel={label}>
      <Text style={{ color: t.text, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: t.text, fontSize: 18, fontWeight: '700' }}>{formatDateTime(value)}</Text>
      {Platform.OS === 'android' ? (
        <Row>
          <Button title="Changer le jour" variant="secondary" onPress={() => openAndroid('date')} />
          <Button title="Changer l’heure" variant="secondary" onPress={() => openAndroid('time')} />
        </Row>
      ) : (
        <Row>
          <DateTimePicker mode="date" display="compact" value={wall.date} minimumDate={minimum ? toWallClock(minimum).date : undefined} onValueChange={(_e, d) => onChange(fromWallClock(d, wall.time))} />
          <DateTimePicker mode="time" display="compact" value={wall.time} onValueChange={(_e, d) => onChange(fromWallClock(wall.date, d))} />
        </Row>
      )}
    </View>
  );
}
