import { format, parseISO, subDays, addDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, differenceInCalendarDays } from "date-fns";

export function toISODate(date: Date = new Date()): string {
  return format(date, "yyyy-MM-dd");
}

export function formatDisplayDate(dateStr: string, pattern = "MMM d, yyyy"): string {
  return format(parseISO(dateStr), pattern);
}

export function getDaysAgoISO(days: number, from: Date = new Date()): string {
  return toISODate(subDays(from, days));
}

export function addDaysISO(dateStr: string, days: number): string {
  return toISODate(addDays(parseISO(dateStr), days));
}

export function getWeekBounds(date: Date = new Date()) {
  const start = startOfWeek(date, { weekStartsOn: 1 });
  const end = endOfWeek(date, { weekStartsOn: 1 });
  return {
    startISO: toISODate(start),
    endISO: toISODate(end),
    start,
    end,
  };
}

export function getMonthBounds(date: Date = new Date()) {
  const start = startOfMonth(date);
  const end = endOfMonth(date);
  return {
    startISO: toISODate(start),
    endISO: toISODate(end),
    start,
    end,
  };
}

export function daysBetweenISO(startISO: string, endISO: string): number {
  return differenceInCalendarDays(parseISO(endISO), parseISO(startISO));
}

export function getTimeGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
