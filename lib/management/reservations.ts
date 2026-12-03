import type { Reservation, RestaurantTable } from "./model";

const BOOKING_MINUTES = 90;

export function getAvailableTables(
  tables: RestaurantTable[],
  reservations: Reservation[],
  restaurantId: string,
  date: string,
  time: string,
  partySize: number,
  editingReservationId?: string | null
) {
  const start = new Date(`${date}T${time}:00`).getTime();
  const end = start + BOOKING_MINUTES * 60_000;
  return tables.filter((table) => {
    if (table.restaurantId !== restaurantId || table.capacity < partySize) return false;
    return !reservations.some((reservation) => {
      if (reservation.id === editingReservationId || reservation.restaurantId !== restaurantId || reservation.tableId !== table.id) return false;
      if (reservation.status !== "RESERVED" && reservation.status !== "OCCUPIED") return false;
      if (reservation.date !== date) return false;
      const reservationStart = new Date(`${reservation.date}T${reservation.time}:00`).getTime();
      const reservationEnd = reservationStart + BOOKING_MINUTES * 60_000;
      return start < reservationEnd && reservationStart < end;
    });
  });
}

export function getTableReservation(
  tableId: string,
  reservations: Reservation[],
  restaurantId: string,
  date: string,
  time: string
) {
  const start = new Date(`${date}T${time}:00`).getTime();
  const end = start + BOOKING_MINUTES * 60_000;
  return reservations.find((reservation) => {
    if (reservation.restaurantId !== restaurantId || reservation.tableId !== tableId || reservation.date !== date) return false;
    if (reservation.status !== "RESERVED" && reservation.status !== "OCCUPIED") return false;
    const reservationStart = new Date(`${reservation.date}T${reservation.time}:00`).getTime();
    const reservationEnd = reservationStart + BOOKING_MINUTES * 60_000;
    return start < reservationEnd && reservationStart < end;
  });
}
