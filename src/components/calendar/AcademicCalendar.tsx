"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus } from "lucide-react";

export type AcademicCalendarEvent = {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  context?: string;
  kind?: string;
  description?: string;
  source: "assignment" | "calendar";
};
type CourseOption = { id: string; title: string };

const dateKey = (date: Date) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
const eventDateKey = (value: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? "";
  return [part("year"), part("month"), part("day")].join("-");
};
const monthLabel = (date: Date) => date.toLocaleDateString("en-KE", { month: "long", year: "numeric" });
const timeLabel = (value: string) => new Date(value).toLocaleTimeString("en-KE", {
  hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Africa/Nairobi",
});

export function AcademicCalendar({
  events,
  courses,
  emptyMessage = "No scheduled learning events.",
  allowEventManagement = true,
}: {
  events: AcademicCalendarEvent[];
  courses: CourseOption[];
  emptyMessage?: string;
  allowEventManagement?: boolean;
}) {
  const today = new Date();
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(() => eventDateKey(today.toISOString()));
  const [showCreate, setShowCreate] = useState(false);
  const byDay = useMemo(() => {
    const map = new Map<string, AcademicCalendarEvent[]>();
    for (const event of events) {
      const key = eventDateKey(event.startAt);
      const current = map.get(key);
      if (current) current.push(event);
      else map.set(key, [event]);
    }
    return map;
  }, [events]);
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1;
    return day > 0 && day <= count ? new Date(month.getFullYear(), month.getMonth(), day) : null;
  });
  const selectedEvents = byDay.get(selected) ?? [];
  function changeMonth(amount: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + amount, 1);
    setMonth(next);
    setSelected(dateKey(next));
  }

  return <div className="space-y-5">
    {allowEventManagement && (
    <section className="rounded-2xl border border-[#e5e0d6] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9b7a3e]">Event management</p><h2 className="mt-1 text-base font-bold">Add to your calendar</h2><p className="mt-1 text-[10px] text-[#898377]">Schedule teaching sessions, office hours or personal events. Times use East Africa Time.</p></div>
        <button type="button" onClick={() => setShowCreate(value => !value)} className="inline-flex items-center gap-2 rounded-xl bg-[#1b1b18] px-4 py-3 text-[11px] font-bold text-white"><Plus size={15}/>{showCreate ? "Close form" : "Create event"}</button>
      </div>
      {showCreate && <form action="/api/instructor/calendar/events" method="post" className="mt-5 grid gap-3 border-t border-[#eee9df] pt-5 sm:grid-cols-2">
        <label className="text-[11px] font-semibold">Event title<input name="title" required minLength={3} maxLength={120} placeholder="e.g. Live web development class" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal"/></label>
        <label className="text-[11px] font-semibold">Event type<select name="eventType" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal"><option value="teaching_session">Teaching session</option><option value="office_hours">Office hours</option><option value="personal">Personal event</option><option value="other">Other</option></select></label>
        <label className="text-[11px] font-semibold">Related course (optional)<select name="courseId" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal"><option value="">No course selected</option>{courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
        <label className="text-[11px] font-semibold">Start date and time<input name="startsAt" type="datetime-local" required className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal"/></label>
        <label className="text-[11px] font-semibold">End date and time<input name="endsAt" type="datetime-local" required className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal"/></label>
        <label className="text-[11px] font-semibold sm:col-span-2">Description / meeting details<textarea name="description" maxLength={2000} rows={2} placeholder="Add a location, meeting link or short note." className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal"/></label>
        <div className="flex items-center justify-between gap-3 sm:col-span-2"><p className="text-[9px] text-[#918a7e]">Events are private to your instructor account.</p><button name="action" value="create" className="rounded-lg bg-[#d7b66f] px-5 py-3 text-xs font-extrabold text-[#211b10]">Save event</button></div>
      </form>}
    </section>

    )}

    <div className="grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
      <section className="rounded-2xl border border-[#e5e0d6] bg-white p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3"><div><p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9b7a3e]">Academic planner</p><h2 className="mt-1 text-lg font-bold">{monthLabel(month)}</h2></div><div className="flex gap-1"><button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month" className="rounded-lg border border-[#e9e4da] p-2 text-[#68635b] hover:bg-[#f8f6f0]"><ChevronLeft size={16}/></button><button type="button" onClick={() => { setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setSelected(eventDateKey(today.toISOString())); }} className="rounded-lg border border-[#e9e4da] px-3 text-[10px] font-semibold text-[#68635b] hover:bg-[#f8f6f0]">Today</button><button type="button" onClick={() => changeMonth(1)} aria-label="Next month" className="rounded-lg border border-[#e9e4da] p-2 text-[#68635b] hover:bg-[#f8f6f0]"><ChevronRight size={16}/></button></div></div>
        <div className="mt-5 grid grid-cols-7 gap-1">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(day => <div key={day} className="py-2 text-center text-[9px] font-bold uppercase tracking-wider text-[#9b978d]">{day}</div>)}{cells.map((date, index) => {
          if (!date) return <div key={"blank-" + index} className="min-h-[54px] rounded-lg bg-[#faf9f6] sm:min-h-[70px]"/>;
          const key = dateKey(date);
          const dayEvents = byDay.get(key) ?? [];
          const isSelected = selected === key;
          const isToday = key === eventDateKey(today.toISOString());
          return <button type="button" key={key} onClick={() => setSelected(key)} className={"relative flex min-h-[54px] flex-col items-center rounded-lg border p-2 text-xs transition sm:min-h-[70px] " + (isSelected ? "border-[#b99a61] bg-[#f5efdf] text-[#5f471f]" : isToday ? "border-[#e4d3ae] bg-[#fcfaf4] text-[#80602c]" : "border-transparent text-[#5e5b54] hover:border-[#e8e1d4] hover:bg-[#faf9f6]")}><span className="font-semibold">{date.getDate()}</span>{dayEvents.length > 0 && <span className="mt-2 flex gap-1">{dayEvents.slice(0, 3).map(event => <i key={event.id} className={"h-1.5 w-1.5 rounded-full " + (event.source === "assignment" ? "bg-[#b28c4c]" : "bg-[#527a70]")}/>)}{dayEvents.length > 3 && <span className="text-[8px]">+</span>}</span>}</button>;
        })}</div>
        <div className="mt-4 flex flex-wrap gap-4 text-[9px] text-[#8b877d]"><span className="inline-flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-[#b28c4c]"/> Assignment window</span><span className="inline-flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-[#527a70]"/> Calendar event</span><span className="inline-flex items-center gap-2"><i className="h-2 w-2 rounded-full border border-[#d8bd83] bg-[#fcfaf4]"/> Today</span></div>
      </section>

      <section className="rounded-2xl border border-[#e5e0d6] bg-white p-5 sm:p-6">
        <p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9b7a3e]">Selected day</p>
        <h2 className="mt-1 text-lg font-bold">{new Date(selected + "T12:00:00+03:00").toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Nairobi" })}</h2>
        <div className="mt-5 space-y-3">{selectedEvents.length ? selectedEvents.map(event => <article key={event.id} className="rounded-xl border border-[#eee9df] bg-[#fcfbf8] p-4">
          <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-semibold text-[#2b2a24]">{event.title}</p>{event.context && <p className="mt-1 text-[10px] text-[#927039]">{event.context}</p>}</div><span className="rounded-full bg-[#f1ecdf] px-2 py-1 text-[8px] font-bold capitalize text-[#80602c]">{event.kind}</span></div>
          <p className="mt-2 flex items-center gap-2 text-[10px] text-[#8a867c]"><Clock3 size={12}/>{timeLabel(event.startAt)}{event.endAt !== event.startAt ? " – " + timeLabel(event.endAt) : ""} EAT</p>
          {event.description && <p className="mt-2 text-[10px] leading-5 text-[#77736b]">{event.description}</p>}
          {event.source === "calendar" && <form action="/api/instructor/calendar/events" method="post" className="mt-3"><input type="hidden" name="action" value="delete"/><input type="hidden" name="eventId" value={event.id}/><button className="text-[10px] font-bold text-[#9b5146] underline underline-offset-4">Delete event</button></form>}
        </article>) : <div className="rounded-xl border border-dashed border-[#ded8cb] p-6 text-center"><CalendarDays className="mx-auto text-[#b39a6b]"/><p className="mt-3 text-xs font-semibold text-[#55534c]">Nothing scheduled</p><p className="mt-1 text-[10px] leading-5 text-[#8b877d]">{emptyMessage}</p></div>}</div>
        <p className="mt-5 text-[9px] leading-5 text-[#9a958a]">{events.length} scheduled {events.length === 1 ? "item" : "items"} in the current dataset.</p>
      </section>
    </div>
  </div>;
}
