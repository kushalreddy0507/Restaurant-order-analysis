"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, ChefHat, Heart, LogOut, MapPin, Menu, ShoppingBag, ShoppingCart, Utensils, CalendarDays, Store, X } from "lucide-react";
import type { AppSection, OrderType, Restaurant } from "@/lib/management/model";
import type { AuthRole } from "@/components/auth/AuthContext";

const NAV: { id: AppSection; label: string; icon: ReactNode }[] = [
  { id: "menu", label: "Menu", icon: <Utensils size={16} /> },
  { id: "customer-favourites", label: "Customer Favourites", icon: <span className="mg-nav-spark">✦</span> },
  { id: "specials", label: "Restaurant Specials", icon: <ChefHat size={16} /> },
  { id: "my-favourites", label: "My Favourites", icon: <Heart size={16} /> },
  { id: "orders", label: "My Orders", icon: <ShoppingBag size={16} /> },
  { id: "dashboard", label: "Operations", icon: <BarChart3 size={16} /> },
];

export function ManagementShell({ children, restaurant, orderType, activeSection, cartCount, role, userName, onSection, onChangeRestaurant, onLogout, reservationLabel }: {
  children: ReactNode;
  restaurant: Restaurant;
  orderType: OrderType;
  activeSection: AppSection;
  cartCount: number;
  role: AuthRole;
  userName: string;
  onSection: (section: AppSection) => void;
  onChangeRestaurant: () => void;
  onLogout: () => void;
  reservationLabel?: string;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const canManageStudio = role === "ADMIN" || role === "MANAGER";
  const roleLabel = `${role[0]}${role.slice(1).toLowerCase()}`;
  const navActive = activeSection === "reservation" ? "menu" : activeSection;
  const modeLabel = orderType === "DINE_IN" ? "Dine-in" : `Online · ${orderType === "TAKEAWAY" ? "Takeaway" : "Delivery"}`;
  const navigate = (section: AppSection) => {
    onSection(section);
    setMobileNavOpen(false);
  };
  const leaveRestaurant = () => {
    setMobileNavOpen(false);
    onChangeRestaurant();
  };
  return (
    <div className="mg-app-frame min-h-screen">
      <header className="mg-topbar flex items-center justify-between bg-white">
        <div className="mg-header-context flex min-w-0 flex-1 items-center gap-3 md:gap-6">
          <button className="mg-brand" onClick={leaveRestaurant} aria-label="Change restaurant">
            <span className="mg-brand-mark"><Store size={18} /></span>
            <span><strong>mise<span>.</span></strong><small>RESTAURANT STUDIO</small></span>
          </button>
          <div className="mg-location"><div className="mg-location-details"><MapPin size={15} /><span>{restaurant.name}</span><i>·</i><span>{restaurant.city}</span><button onClick={leaveRestaurant}>Change</button></div><span className="mg-service-chip"><span className="mg-live-dot" />{modeLabel}</span></div>
        </div>
        <div className="mg-top-actions flex items-center gap-2">
          <button type="button" className="mg-header-cart inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs" onClick={() => navigate("orders")} aria-label={`Open cart, ${cartCount} items`}><ShoppingCart size={18} /><span>Cart</span><b>{cartCount}</b></button>
          <span className="mg-account" title={userName}><span className="mg-account-avatar" aria-hidden="true">{userName.slice(0, 1).toUpperCase()}</span><span className="sr-only">Signed in as {userName}, </span>{roleLabel}</span>
          <button type="button" className="mg-signout mg-signout-labelled" onClick={onLogout}><LogOut size={15} aria-hidden="true" /> Sign out</button>
        </div>
        <button className="mg-mobile-nav-toggle flex w-full items-center justify-between rounded-lg border bg-white px-3 py-2 text-[10px] md:hidden" onClick={() => setMobileNavOpen((open) => !open)} aria-expanded={mobileNavOpen} aria-controls="mg-main-navigation"><span>{mobileNavOpen ? <X size={17} /> : <Menu size={17} />}</span>{mobileNavOpen ? "Close" : "Menu"}</button>
      </header>
      {canManageStudio ? <div className="px-4 py-2 md:hidden"><button type="button" className="mg-btn mg-btn-primary" onClick={() => navigate("studio-analytics")} aria-pressed={navActive === "studio-analytics"}><BarChart3 size={16} /> Revenue &amp; Analytics</button></div> : null}
      <nav id="mg-main-navigation" className={`mg-nav flex items-stretch bg-white md:flex-row ${mobileNavOpen ? "is-open" : ""}`} aria-label="Main navigation">
        {canManageStudio ? <span className="hidden items-center md:inline-flex"><button type="button" className={navActive === "studio-analytics" ? "active" : ""} onClick={() => navigate("studio-analytics")} aria-pressed={navActive === "studio-analytics"}><BarChart3 size={16} /> Revenue &amp; Analytics</button></span> : null}
        {NAV.filter((item) => item.id !== "dashboard" || role === "ADMIN").map((item) => <button key={item.id} onClick={() => navigate(item.id)} className={navActive === item.id ? "active" : ""}>{item.icon}<span>{item.label}</span>{item.id === "orders" && cartCount > 0 ? <b>{cartCount}</b> : null}</button>)}
        {canManageStudio ? <Link className="mg-btn mg-btn-ghost self-center" href="/management/workspace"><Store size={16} /> Manage Studio</Link> : null}
      </nav>
      {reservationLabel ? <button className="mg-reservation-strip" onClick={() => navigate("reservation")}><CalendarDays size={15} /><span>Table booked · {reservationLabel}</span><span className="mg-strip-action">View reservation</span></button> : null}
      <main className="mg-main mx-auto w-full">{children}</main>
      <footer className="mg-footer"><span>© 2026 Mise Restaurant Studio</span><span><span className="mg-live-dot" /> Secure workspace · Data saved to PostgreSQL</span></footer>
      <button className="mg-back-floating" onClick={onChangeRestaurant}><ArrowLeft size={14} /><span>Restaurant</span></button>
    </div>
  );
}
