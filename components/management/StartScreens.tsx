import { ArrowRight, BarChart3, Bike, Check, ChevronLeft, Clock3, MapPin, ShieldCheck, Utensils, Wine } from "lucide-react";
import Link from "next/link";
import type { OrderType, Restaurant } from "@/lib/management/model";

function StudioLinks() {
  return <nav className="flex flex-wrap gap-2 py-2" aria-label="Studio tools">
    <Link className="mg-btn mg-btn-primary" href="/management/analytics"><BarChart3 size={16} /> Revenue &amp; Analytics</Link>
    <Link className="mg-btn mg-btn-ghost" href="/management/workspace">Manage Studio</Link>
  </nav>;
}

export function RestaurantPicker({ restaurants, onChoose, canManageStudio }: { restaurants: Restaurant[]; onChoose: (restaurant: Restaurant) => void; canManageStudio: boolean }) {
  return (
    <main className="mg-start-page">
      <header className="mg-start-brand"><span className="mg-brand-mark"><span>m</span></span><div><strong>mise<span>.</span></strong><small>RESTAURANT STUDIO</small></div>{!canManageStudio ? <span className="mg-start-badge">YOUR TABLE, YOUR WAY</span> : null}</header>
      {canManageStudio ? <StudioLinks /> : null}
      <section className="mg-welcome-grid">
        <div className="mg-welcome-copy"><span className="mg-kicker">GOOD FOOD STARTS HERE</span><h1>Make it a<br /><em>good meal.</em></h1><p>Choose a restaurant, find your favourites, and let us take care of the rest.</p><div className="mg-welcome-perks"><span><ShieldCheck size={16} /> Curated kitchens</span><span><Clock3 size={16} /> Easy reservations</span></div><div className="mg-decoration">✳</div></div>
        <div className="mg-picker-panel"><div className="mg-picker-heading"><div><span className="mg-kicker">STEP 01 / RESTAURANT</span><h2>Where are we eating?</h2><p>Pick a place to get started.</p></div><span className="mg-step">01 <i>/ 02</i></span></div>
          <div className="mg-restaurant-list">{restaurants.map((restaurant, index) => <button className="mg-restaurant-choice" key={restaurant.id} onClick={() => onChoose(restaurant)}><span className={`mg-restaurant-monogram ${restaurant.tone}`}>{restaurant.mark}</span><span className="mg-restaurant-copy"><strong>{restaurant.name}</strong><small><MapPin size={12} />{restaurant.city} <i>·</i> {restaurant.description}</small></span>{restaurant.hasBar ? <span className="mg-restaurant-bar"><Wine size={13} /> Bar</span> : <span className="mg-family-badge">No Bar</span>}<span className="mg-restaurant-index">0{index + 1}</span><ArrowRight size={17} className="mg-restaurant-arrow" /></button>)}</div>
          <small className="mg-picker-foot">{restaurants.length ? "A table for every kind of occasion." : "Add an outlet in Manage Studio to get started."}</small>
        </div>
      </section>
      <footer className="mg-start-footer"><span>Fresh menus. Thoughtful moments.</span><span> Bengaluru · Mysuru · Hyderabad</span></footer>
    </main>
  );
}

export function ModePicker({ restaurant, onBack, onChoose, canManageStudio }: { restaurant: Restaurant; onBack: () => void; onChoose: (type: OrderType) => void; canManageStudio: boolean }) {
  return (
    <main className="mg-start-page mg-mode-page">
      <header className="mg-start-brand"><span className="mg-brand-mark"><span>m</span></span><div><strong>mise<span>.</span></strong><small>RESTAURANT STUDIO</small></div><span className="mg-start-badge">A TABLE FOR YOU</span></header>
      {canManageStudio ? <StudioLinks /> : null}
      <section className="mg-mode-panel"><button className="mg-back-link" onClick={onBack}><ChevronLeft size={16} /> Back to restaurants</button><div className="mg-mode-title"><span className="mg-kicker">STEP 02 / HOW TO ENJOY</span><span className={`mg-restaurant-monogram ${restaurant.tone}`}>{restaurant.mark}</span><h1>How would you like<br /><em>to enjoy {restaurant.name}?</em></h1><p>Choose your experience. You can change this before placing your order.</p></div>
        <div className="mg-mode-grid"><button className="mg-mode-card dine" onClick={() => onChoose("DINE_IN")}><span className="mg-mode-number">01</span><span className="mg-mode-icon"><Utensils size={22} strokeWidth={1.5} /></span><strong>Offline · Dine-in</strong><small>Find a table and settle in. Reserve a spot for your party, then order when you're ready.</small><span className="mg-mode-link">Reserve a table <ArrowRight size={15} /></span></button><div className="mg-online-choice"><span className="mg-mode-number">02</span><span className="mg-mode-icon"><Bike size={22} strokeWidth={1.5} /></span><strong>Online order</strong><small>Enjoy it wherever you are. Choose pickup or have your meal delivered.</small><div className="mg-online-buttons"><button onClick={() => onChoose("TAKEAWAY")}>Takeaway <ArrowRight size={14} /></button><button onClick={() => onChoose("DELIVERY")}>Delivery <ArrowRight size={14} /></button></div></div></div>
        <div className="mg-mode-note"><Check size={15} /> {restaurant.hasBar ? "Bar menu is available at this restaurant for dine-in." : "This family restaurant does not serve alcohol."}</div>
      </section>
      <footer className="mg-start-footer"><span>Good food, your way.</span><span><span className="mg-live-dot" /> Open today · 11:00 am – 10:30 pm</span></footer>
    </main>
  );
}
