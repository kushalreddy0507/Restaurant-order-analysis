import { ArrowLeft, ArrowRight, BarChart3, Bike, MapPin, ShoppingBag, Utensils, Wine } from "lucide-react";
import Link from "next/link";
import type { OrderType, Restaurant } from "@/lib/management/model";
import styles from "./start-screens.module.css";

function SelectionHeader({ canManageStudio }: { canManageStudio: boolean }) {
  return (
    <header className={styles.header}>
      <div className={`${styles.frame} ${styles.headerInner}`}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">m</span>
          <span><strong>mise<span>.</span></strong><small>Restaurant Studio</small></span>
        </div>
        {canManageStudio ? (
          <nav className={styles.studioLinks} aria-label="Studio tools">
            <Link href="/management/analytics"><BarChart3 size={16} aria-hidden="true" /> Revenue &amp; Analytics</Link>
            <Link href="/management/workspace">Manage Studio</Link>
          </nav>
        ) : null}
      </div>
    </header>
  );
}

export function RestaurantPicker({ restaurants, onChoose, canManageStudio }: {
  restaurants: Restaurant[];
  onChoose: (restaurant: Restaurant) => void;
  canManageStudio: boolean;
}) {
  return (
    <main className={styles.page}>
      <SelectionHeader canManageStudio={canManageStudio} />
      <div className={`${styles.frame} ${styles.restaurants}`}>
        <div className={styles.diningPhoto} aria-hidden="true" />
        <section className={styles.restaurantOptions} aria-labelledby="restaurant-picker-title">
          <h1 id="restaurant-picker-title">Choose a restaurant.</h1>
          <p className={styles.intro}>Pick a location to see its menu and choose how you’d like to order.</p>
          {restaurants.length ? (
            <ul className={styles.list}>
              {restaurants.map((restaurant) => (
                <li key={restaurant.id}>
                  <button type="button" className={styles.restaurant} onClick={() => onChoose(restaurant)}>
                    <span className={styles.monogram} aria-hidden="true">{restaurant.mark}</span>
                    <span className={styles.restaurantCopy}>
                      <strong>{restaurant.name}</strong>
                      <span className={styles.location}><MapPin size={14} aria-hidden="true" /> {restaurant.city}</span>
                      {restaurant.description ? <span>{restaurant.description}</span> : null}
                    </span>
                    <span className={styles.restaurantEnd}>
                      <ArrowRight size={18} aria-hidden="true" />
                      <span className={styles.barLabel}>
                        {restaurant.hasBar ? <><Wine size={13} aria-hidden="true" /> Bar</> : "No bar"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className={styles.empty}>Add an outlet in Manage Studio to get started.</p>}
        </section>
      </div>
    </main>
  );
}

const diningOptions = [
  { type: "DINE_IN", title: "Dine-in", detail: "Reserve a table for your group and order from there.", action: "Reserve a table", Icon: Utensils },
  { type: "TAKEAWAY", title: "Takeaway", detail: "Order from the menu and collect your meal at the restaurant.", action: "Order for pickup", Icon: ShoppingBag },
  { type: "DELIVERY", title: "Delivery", detail: "Browse the menu and order a meal to be delivered.", action: "Order for delivery", Icon: Bike },
] as const;

export function ModePicker({ restaurant, onBack, onChoose, canManageStudio }: {
  restaurant: Restaurant;
  onBack: () => void;
  onChoose: (type: OrderType) => void;
  canManageStudio: boolean;
}) {
  return (
    <main className={styles.page}>
      <SelectionHeader canManageStudio={canManageStudio} />
      <div className={`${styles.frame} ${styles.modes}`}>
        <button type="button" className={styles.back} onClick={onBack}>
          <ArrowLeft size={17} aria-hidden="true" /> Back to restaurants
        </button>
        <div className={styles.modeHeading}>
          <p className={styles.location}>{restaurant.name} <span aria-hidden="true">·</span> {restaurant.city}</p>
          <h1>How would you like to order?</h1>
        </div>
        <div className={styles.modeGrid}>
          {diningOptions.map(({ type, title, detail, action, Icon }) => (
            <button key={type} type="button" className={styles.mode} onClick={() => onChoose(type)}>
              <span className={styles.modeIcon}><Icon size={22} aria-hidden="true" /></span>
              <strong>{title}</strong>
              <span className={styles.modeDetail}>{detail}</span>
              <span className={styles.modeAction}>{action}<ArrowRight size={17} aria-hidden="true" /></span>
            </button>
          ))}
        </div>
        <p className={styles.serviceNote}>
          {restaurant.hasBar ? "A bar menu is available when dining in." : "This restaurant does not serve alcohol."}
        </p>
      </div>
    </main>
  );
}
