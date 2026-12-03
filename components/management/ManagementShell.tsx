import type { ReactNode } from "react";
import { ArrowLeft, BarChart3, ChefHat, Heart, MapPin, ShoppingBag, Utensils, CalendarDays, Store } from "lucide-react";
import type { AppSection, OrderType, Restaurant } from "@/lib/management/model";

const NAV: { id: AppSection; label: string; icon: ReactNode }[] = [
  { id: "menu", label: "Menu", icon: <Utensils size={16} /> },
  { id: "customer-favourites", label: "Customer Favourites", icon: <span className="mg-nav-spark">✦</span> },
  { id: "specials", label: "Restaurant Specials", icon: <ChefHat size={16} /> },
  { id: "my-favourites", label: "My Favourites", icon: <Heart size={16} /> },
  { id: "orders", label: "My Orders", icon: <ShoppingBag size={16} /> },
  { id: "dashboard", label: "Dashboard (admin)", icon: <BarChart3 size={16} /> },
];

export function ManagementShell({ children, restaurant, orderType, activeSection, cartCount, onSection, onChangeRestaurant, reservationLabel }: {
  children: ReactNode;
  restaurant: Restaurant;
  orderType: OrderType;
  activeSection: AppSection;
  cartCount: number;
  onSection: (section: AppSection) => void;
  onChangeRestaurant: () => void;
  reservationLabel?: string;
}) {
  const navActive = activeSection === "reservation" ? "menu" : activeSection;
  return (
    <div className="mg-app-frame">
      <header className="mg-topbar">
        <button className="mg-brand" onClick={onChangeRestaurant} aria-label="Change restaurant">
          <span className="mg-brand-mark"><Store size={18} /></span>
          <span><strong>mise<span>.</span></strong><small>RESTAURANT STUDIO</small></span>
        </button>
        <div className="mg-location"><MapPin size={15} /><span>{restaurant.name}</span><i>·</i><span>{restaurant.city}</span><button onClick={onChangeRestaurant}>Change</button></div>
        <div className="mg-top-actions"><span className="mg-service-chip"><span className="mg-live-dot" />{orderType === "DINE_IN" ? "Dine-in" : orderType === "TAKEAWAY" ? "Takeaway" : "Delivery"}</span><button className="mg-profile" aria-label="Demo profile">K</button></div>
      </header>
      <nav className="mg-nav" aria-label="Main navigation">
        {NAV.map((item) => <button key={item.id} onClick={() => onSection(item.id)} className={navActive === item.id ? "active" : ""}>{item.icon}<span>{item.label}</span>{item.id === "orders" && cartCount > 0 ? <b>{cartCount}</b> : null}</button>)}
      </nav>
      {reservationLabel ? <button className="mg-reservation-strip" onClick={() => onSection("reservation")}><CalendarDays size={15} /><span>Table booked · {reservationLabel}</span><span className="mg-strip-action">View reservation</span></button> : null}
      <main className="mg-main">{children}</main>
      <footer className="mg-footer"><span>© 2026 Mise Restaurant Studio</span><span><span className="mg-live-dot" /> Demo workspace · Saved in this browser</span></footer>
      <button className="mg-back-floating" onClick={onChangeRestaurant}><ArrowLeft size={14} /><span>Restaurant</span></button>
    </div>
  );
}
