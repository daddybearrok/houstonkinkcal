import type { EventInput } from '@fullcalendar/core';
export const CALENDAR_ZONE: string;
export type CalendarRange = {start:unknown;end:unknown;startInstant:string;endInstant:string;startDate:string;endDate:string};
export function calendarRange(start:string|null,end:string|null):CalendarRange;
export function expandCalendar(rows:unknown[],range:CalendarRange):{events:EventInput[];omitted:number};
