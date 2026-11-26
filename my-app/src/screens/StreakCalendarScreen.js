import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { FONTS } from '../constants/fonts';
import { toKey } from '../utils/streak';

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export default function StreakCalendarScreen({
  activeDays = [],
  currentStreak = 0,
  onBack,
}) {
  const [monthDate, setMonthDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const activeDaySet = useMemo(() => new Set(activeDays), [activeDays]);
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const today = new Date();
  const todayKey = toKey(today);
  const monthTitle = monthDate.toLocaleDateString('id-ID', { month: 'long' });
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(year, month, index - firstDayOffset + 1);
    const key = toKey(date);
    return {
      key,
      day: date.getDate(),
      inMonth: date.getMonth() === month,
      active: activeDaySet.has(key),
      isToday: key === todayKey,
    };
  });
  const monthActiveDays = cells.filter((cell) =>
    cell.inMonth && cell.active,
  ).length;
  const isCurrentOrFutureMonth = year > today.getFullYear() ||
    (year === today.getFullYear() && month >= today.getMonth());

  const changeMonth = (offset) => {
    setMonthDate((current) =>
      new Date(current.getFullYear(), current.getMonth() + offset, 1),
    );
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.pageHeader}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Kembali ke beranda"
          onPress={onBack}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.ink} />
        </TouchableOpacity>
        <Text style={styles.pageTitle}>Kalender streak</Text>
      </View>

      <View style={styles.monthHeader}>
        <View style={styles.monthTitleRow}>
          <Text style={styles.monthTitle}>{monthTitle}</Text>
          <Text style={styles.yearTitle}>{year}</Text>
        </View>
        <View style={styles.monthNavigation}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Bulan sebelumnya"
            onPress={() => changeMonth(-1)}
            style={styles.monthButton}
          >
            <Ionicons name="chevron-back" size={18} color={COLORS.blue} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Bulan berikutnya"
            disabled={isCurrentOrFutureMonth}
            onPress={() => changeMonth(1)}
            style={[
              styles.monthButton,
              isCurrentOrFutureMonth && styles.monthButtonDisabled,
            ]}
          >
            <Ionicons
              name="chevron-forward"
              size={18}
              color={isCurrentOrFutureMonth ? COLORS.muted : COLORS.blue}
            />
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.monthSummary}>
        {monthActiveDays} hari aktif bulan ini
      </Text>

      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((day) => (
          <View key={day} style={styles.weekdayPill}>
            <Text style={styles.weekdayText}>{day}</Text>
          </View>
        ))}
      </View>

      <View style={styles.calendarGrid}>
        {cells.map((cell) => (
          <View
            key={cell.key}
            style={[
              styles.dayCell,
              !cell.inMonth && styles.outsideMonthCell,
              cell.isToday && styles.todayCell,
              cell.active && cell.isToday && styles.todayActiveCell,
            ]}
          >
            <Text
              style={[
                styles.dayNumber,
                !cell.inMonth && styles.outsideMonthText,
                cell.isToday && styles.todayText,
              ]}
            >
              {cell.day}
            </Text>
            {cell.active ? (
              <Ionicons
                name="flame"
                size={22}
                color={cell.inMonth ? COLORS.red : COLORS.muted}
                style={styles.flame}
              />
            ) : null}
          </View>
        ))}
      </View>

      <View style={styles.summaryCard}>
        <Ionicons name="flame" size={20} color={COLORS.red} />
        <Text style={styles.summaryText}>
          {currentStreak > 0
            ? `Streak saat ini: ${currentStreak} hari. Api menandai hari kamu belajar.`
            : 'Belajar hari ini untuk menyalakan streak dan menandai kalender.'}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 28 },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.white,
  },
  pageTitle: {
    fontFamily: FONTS.serif,
    fontSize: 30,
    color: COLORS.ink,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.blue,
    borderStyle: 'dashed',
    paddingBottom: 10,
  },
  monthTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  monthTitle: {
    fontFamily: FONTS.serif,
    fontSize: 34,
    color: COLORS.blue,
    textTransform: 'capitalize',
  },
  yearTitle: {
    fontFamily: FONTS.serif,
    fontSize: 30,
    color: COLORS.blue,
  },
  monthNavigation: { flexDirection: 'row', gap: 6 },
  monthButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  monthButtonDisabled: { borderColor: COLORS.addCreamDark },
  monthSummary: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: COLORS.text,
    marginTop: 8,
    marginBottom: 14,
  },
  weekdayRow: { flexDirection: 'row', gap: 4, marginBottom: 10 },
  weekdayPill: {
    flex: 1,
    minHeight: 34,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  weekdayText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    color: COLORS.blue,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: COLORS.blue,
  },
  dayCell: {
    width: '14.2857%',
    minHeight: 68,
    padding: 5,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.blue,
    backgroundColor: COLORS.background,
  },
  outsideMonthCell: {
    backgroundColor: '#FAFAF3',
    borderColor: COLORS.addCreamDark,
  },
  todayCell: { backgroundColor: COLORS.sky },
  todayActiveCell: { backgroundColor: COLORS.yellow },
  dayNumber: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: COLORS.ink,
  },
  outsideMonthText: { color: COLORS.muted },
  todayText: { fontFamily: FONTS.sansSemi, color: COLORS.ink },
  flame: { alignSelf: 'center', marginTop: 4 },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
    backgroundColor: COLORS.white,
  },
  summaryText: {
    flex: 1,
    fontFamily: FONTS.sans,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.text,
  },
});
