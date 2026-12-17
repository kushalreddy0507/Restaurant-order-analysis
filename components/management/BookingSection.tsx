"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Check, Clock3, Edit3, Users, X } from "lucide-react";
import type { Reservation, RestaurantTable } from "@/lib/management/model";
import { getTableReservation } from "@/lib/management/reservations";
import { Panel, PanelHeading, StatusPill } from "./ManagementShared";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";

const TIME_SLOTS = Array.from({ length: 23 }, (_, index) => {
  const hour = Math.floor(index / 2) + 11;
  const minute = index % 2 ? "30" : "00";
  return `${String(hour).padStart(2, "0")}:${minute}`;
});

function formatDateKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function initialBookingSlot() {
  const now = new Date();
  const todayKey = formatDateKey(now);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const nextTodaySlot = TIME_SLOTS.find((slot) => {
    const [h, m] = slot.split(":").map(Number);
    return h * 60 + m >= currentMinutes + 10;
  });
  if (nextTodaySlot) {
    const preferred = "19:30";
    const [ph, pm] = preferred.split(":").map(Number);
    const defaultTime = ph * 60 + pm >= currentMinutes + 10 ? preferred : nextTodaySlot;
    return { todayKey, date: todayKey, time: defaultTime };
  }
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return { todayKey, date: formatDateKey(tomorrow), time: "19:30" };
}

export function BookingSection({ restaurantId, tables, reservations, activeReservationId, canManageReservations, onReserve, onCancel, onSeat, onContinue }: {
  restaurantId: string;
  tables: RestaurantTable[];
  reservations: Reservation[];
  activeReservationId: string | null;
  canManageReservations: boolean;
  onReserve: (input: { id?: string; guestName: string; partySize: number; date: string; time: string; tableId: string }) => Promise<boolean>;
  onCancel: (id: string) => void;
  onSeat: (id: string) => void;
  onContinue: () => void;
}) {
  const initial = initialBookingSlot();
  const todayKey = initial.todayKey;
  const [guestName, setGuestName] = useState("");
  const [partySize, setPartySize] = useState(2);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [selectedTableId, setSelectedTableId] = useState("");
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [available, setAvailable] = useState<RestaurantTable[]>([]);
  const [availabilityError, setAvailabilityError] = useState("");
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [waitlistEntries, setWaitlistEntries] = useState<Array<{ id: string; status: string; requestedFor: string }>>([]);
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const [waitlistMessage, setWaitlistMessage] = useState("");
  const activeReservation = reservations.find((reservation) => reservation.id === activeReservationId && reservation.status !== "CANCELLED");
  const restaurantReservations = reservations.filter((reservation) => reservation.restaurantId === restaurantId && !["CANCELLED", "NO_SHOW"].includes(reservation.status)).sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));

  const isSlotInPast = (candidateDate: string, candidateTime: string) => {
    if (candidateDate < todayKey) return true;
    if (candidateDate > todayKey) return false;
    const now = new Date();
    const [h, m] = candidateTime.split(":").map(Number);
    return h * 60 + m < now.getHours() * 60 + now.getMinutes() - 4;
  };
  const invalidSlot = isSlotInPast(date, time) || !TIME_SLOTS.includes(time);

  useEffect(() => {
    let current = true;
    setAvailabilityLoading(true);
    setAvailabilityError("");
    apiClient.get<{ tables: RestaurantTable[] }>("/tables/availability", { params: { restaurantId, date, time, partySize, ...(editing ? { excludeReservationId: editing.id } : {}) } })
      .then(({ data }) => { if (current) setAvailable(data.tables); })
      .catch(() => { if (current) { setAvailable([]); setAvailabilityError("We could not check live table availability. Please try again."); } })
      .finally(() => { if (current) setAvailabilityLoading(false); });
    return () => { current = false; };
  }, [restaurantId, date, time, partySize, editing, reservations]);

  useEffect(() => {
    if (canManageReservations) return;
    let current = true;
    const refreshWaitlist = () => apiClient.get<{ entries: Array<{ id: string; status: string; requestedFor: string }> }>("/reservations/waitlist", { params: { restaurantId } }).then(({ data }) => { if (current) setWaitlistEntries(data.entries.filter((entry) => ["WAITING", "NOTIFIED"].includes(entry.status))); }).catch(() => undefined);
    void refreshWaitlist();
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") void refreshWaitlist(); }, 30_000);
    return () => { current = false; window.clearInterval(interval); };
  }, [canManageReservations, restaurantId]);

  useEffect(() => {
    if (!available.some((table) => table.id === selectedTableId)) setSelectedTableId(available[0]?.id ?? "");
  }, [available, selectedTableId]);

  useEffect(() => {
    if (!editing) return;
    setGuestName(editing.guestName);
    setPartySize(editing.partySize);
    setDate(editing.date);
    setTime(editing.time);
    setSelectedTableId(editing.tableId);
  }, [editing]);

  async function submitReservation() {
    if (submitting || invalidSlot || !guestName.trim() || !available.some((table) => table.id === selectedTableId)) return;
    setSubmitting(true);
    try {
      const saved = await onReserve({ id: editing?.id, guestName: guestName.trim(), partySize, date, time, tableId: selectedTableId });
      if (!saved) return;
      setMessage(editing ? "Reservation updated. Your table is still yours." : "Your table is reserved. We can’t wait to see you.");
      setEditing(null);
      setGuestName("");
      setSelectedTableId("");
    } finally {
      setSubmitting(false);
    }
  }

  async function joinWaitlist() {
    if (waitlistBusy || availabilityLoading || available.length || invalidSlot || availabilityError) return;
    setWaitlistBusy(true); setWaitlistMessage("");
    try {
      const { data } = await apiClient.post<{ entry: { id: string; status: string; requestedFor: string } }>("/reservations/waitlist", { restaurantId, guestName: guestName.trim() || undefined, partySize, date, time });
      setWaitlistEntries((current) => [data.entry, ...current.filter((entry) => entry.id !== data.entry.id)]);
      setWaitlistMessage("You’re on the waitlist. We’ll update your Mise account if a table opens.");
    } catch (error) { setWaitlistMessage(apiErrorMessage(error, "We couldn’t add you to the waitlist. Please try again.")); }
    finally { setWaitlistBusy(false); }
  }

  function cancelEditing() {
    setEditing(null);
    setGuestName("");
    setSelectedTableId("");
  }

  return (
    <div className="mg-content-page">
      <div className="mg-page-heading"><div><span className="mg-kicker">A PLACE AT THE TABLE</span><h1>Reserve your table</h1><p>Choose a time and party size. We’ll only show tables that fit and are free.</p></div><span className="mg-result-count"><CalendarDays size={14} /> 90-minute seating</span></div>
      {activeReservation ? <Panel className="mg-booking-confirmed"><span className="mg-confirm-icon"><Check size={18} /></span><div><span className="mg-kicker">YOU’RE ALL SET</span><h2>Booking {activeReservation.bookingCode ?? activeReservation.id}</h2><p>{activeReservation.guestName} · {activeReservation.partySize} guests · {activeReservation.date} at {activeReservation.time} · Table {activeReservation.tableLabel ?? activeReservation.tableId.slice(-3)}</p></div><button className="mg-btn mg-btn-primary" onClick={onContinue}>Order for my table <ArrowRight size={15} /></button></Panel> : null}
      {message ? <div className="mg-inline-success"><Check size={15} /> {message}<button onClick={() => setMessage("")} aria-label="Dismiss"><X size={14} /></button></div> : null}
      <div className="mg-booking-layout">
        <Panel className="mg-booking-form"><PanelHeading title={editing ? "Change your booking" : "Find a table"} hint="Tell us a little about your visit." />
          <div className="mg-booking-fields"><label><span>Guest name</span><input className="mg-input" value={guestName} onChange={(event) => setGuestName(event.target.value)} placeholder="Name for the reservation" /></label><label><span>Party size</span><select className="mg-input" value={partySize} onChange={(event) => { setPartySize(Number(event.target.value)); setAvailable([]); setSelectedTableId(""); }}>{[1,2,3,4,5,6,7,8].map((size) => <option key={size} value={size}>{size} {size === 1 ? "guest" : "guests"}</option>)}</select></label><label><span>Date</span><input className="mg-input" type="date" min={todayKey} value={date} onChange={(event) => {
            const nextDate = event.target.value;
            setDate(nextDate);
            setAvailable([]);
            setSelectedTableId("");
            if (nextDate === todayKey && isSlotInPast(nextDate, time)) {
              const nextValid = TIME_SLOTS.find((slot) => !isSlotInPast(nextDate, slot));
              if (nextValid) setTime(nextValid);
            }
          }} /></label><label><span>Time</span><select className="mg-input" value={time} onChange={(event) => { setTime(event.target.value); setAvailable([]); setSelectedTableId(""); }}>{TIME_SLOTS.map((value) => { const past = isSlotInPast(date, value); return <option key={value} value={value} disabled={past}>{new Date(`2000-01-01T${value}:00`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}{past ? " (Past)" : ""}</option>; })}</select></label></div>
          <div className="mg-availability-header"><div><strong>Table layout</strong><small>{availabilityLoading ? "Checking table availability…" : `${available.length} table${available.length === 1 ? "" : "s"} fit your party at this time`}</small>{availabilityError ? <small className="mg-out">{availabilityError}</small> : null}</div><span><i className="mg-table-dot free" /> Available <i className="mg-table-dot reserved" /> Reserved</span></div>
          <div className="mg-table-layout">{tables.filter((table) => table.restaurantId === restaurantId).map((table) => {
            const reserved = getTableReservation(table.id, reservations, restaurantId, date, time);
            const isAvailable = available.some((item) => item.id === table.id);
            const status = reserved?.status === "OCCUPIED" ? "Occupied" : reserved ? "Reserved" : isAvailable ? "Available" : "Too small";
            return <button key={table.id} className={`mg-table-tile ${isAvailable ? "available" : reserved?.status === "OCCUPIED" ? "occupied" : reserved ? "reserved" : "too-small"} ${selectedTableId === table.id ? "selected" : ""}`} onClick={() => isAvailable && setSelectedTableId(table.id)} disabled={!isAvailable}><span className="mg-table-surface">{table.label}</span><span><Users size={12} /> {table.capacity} seats</span><small>{status}</small></button>;
          })}</div>
          {!canManageReservations && !availabilityLoading && !availabilityError && available.length === 0 && !invalidSlot && !editing ? <div className="mg-waitlist-box"><div><strong>Nothing free at that time?</strong><small>Join the guest waitlist for this branch and party size.</small></div><button type="button" className="mg-btn mg-btn-ghost" onClick={() => void joinWaitlist()} disabled={waitlistBusy}>{waitlistBusy ? "Adding you…" : "Join waitlist"}<ArrowRight size={14} /></button>{waitlistMessage ? <small role="status">{waitlistMessage}</small> : null}</div> : null}
          {waitlistEntries.length ? <div className="mg-waitlist-status"><strong>Your Mise waitlist</strong>{waitlistEntries.map((entry) => <small key={entry.id}>{entry.status === "NOTIFIED" ? "A table may be ready. Open Your Mise for the branch update." : `Waiting for ${new Date(entry.requestedFor).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`}</small>)}</div> : null}
          <div className="mg-booking-footer">{editing ? <button className="mg-btn mg-btn-ghost" onClick={cancelEditing}>Cancel editing</button> : <span><Clock3 size={14} /> Reservations include a 90-minute seating window.</span>}<button className="mg-btn mg-btn-primary" onClick={submitReservation} disabled={submitting || invalidSlot || !guestName.trim() || !available.some((table) => table.id === selectedTableId)}>{submitting ? "Reserving…" : editing ? "Save changes" : "Confirm reservation"}<ArrowRight size={15} /></button></div>
        </Panel>
          <Panel className="mg-reservations-panel"><PanelHeading title="Your bookings" hint="Manage upcoming visits." />{restaurantReservations.length ? <div className="mg-reservation-list">{restaurantReservations.map((reservation) => <div className="mg-reservation-row" key={reservation.id}><span className="mg-reservation-calendar"><span>{new Date(`${reservation.date}T12:00:00`).toLocaleDateString("en-IN", { month: "short" }).toUpperCase()}</span><strong>{new Date(`${reservation.date}T12:00:00`).getDate()}</strong></span><div className="mg-reservation-copy"><strong>{reservation.guestName}</strong><small>{reservation.time} · {reservation.partySize} guests · {reservation.tableLabel ?? reservation.tableId.slice(-3)}</small><small className="mg-booking-id">{reservation.bookingCode ?? reservation.id}</small></div><div className="mg-reservation-actions"><StatusPill tone={reservation.status === "OCCUPIED" ? "purple" : "green"}>{reservation.status === "OCCUPIED" ? "Seated" : "Reserved"}</StatusPill>{reservation.status === "RESERVED" ? <><button onClick={() => setEditing(reservation)} aria-label={`Edit ${reservation.bookingCode ?? reservation.id}`}><Edit3 size={14} /></button><button onClick={() => onCancel(reservation.id)} aria-label={`Cancel ${reservation.bookingCode ?? reservation.id}`}><X size={14} /></button>{canManageReservations ? <button className="mg-seat-btn" onClick={() => onSeat(reservation.id)}>Seat guest</button> : null}</> : null}</div></div>)}</div> : <div className="mg-empty mg-reservation-empty"><span>⌂</span><strong>No bookings yet</strong><small>Once you reserve a table, you’ll be able to manage it here.</small></div>}</Panel>
      </div>
    </div>
  );
}
