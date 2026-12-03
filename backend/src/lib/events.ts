import { EventEmitter } from "node:events";

export type OrderEvent = {
  restaurantId: string;
  orderId: string;
  userId: string;
  status: string;
  queuePosition?: number;
};

export const orderEvents = new EventEmitter();
orderEvents.setMaxListeners(0);

export function publishOrderEvent(event: OrderEvent) {
  orderEvents.emit(`restaurant:${event.restaurantId}`, event);
}
