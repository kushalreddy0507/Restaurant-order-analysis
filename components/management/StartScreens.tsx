import { ArrowLeft, ArrowRight, BarChart3, Bike, LoaderCircle, MapPin, RefreshCw, ShoppingBag, Utensils, Wine } from "lucide-react";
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
        <div className={`${styles.diningPhoto} mg-welcome-copy`}>
          <span className="mg-kicker">GOOD FOOD STARTS HERE</span>
          <h1>Make it a<br /><em>good meal.</em></h1>
          <p>Choose a restaurant, find your favourites, and let us take care of the rest.</p>
        </div>
        <section className={styles.restaurantOptions} aria-labelledby="restaurant-picker-title">
          <div className={`${styles.intro} mg-picker-heading`}>
            <div>
              <h2 id="restaurant-picker-title">Where are we eating?</h2>
              <p>Pick a place to get started.</p>
            </div>
          </div>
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
  { type: "DINE_IN", title: "Offline · Dine-in", detail: "Find a table and settle in. Reserve a spot for your party, then order when you're ready.", action: "Reserve a table", Icon: Utensils },
  { type: "TAKEAWAY", title: "Takeaway", detail: "Order from the menu and collect your meal at the restaurant.", action: "Order for pickup", Icon: ShoppingBag },
  { type: "DELIVERY", title: "Delivery", detail: "Browse the menu and order a meal to be delivered.", action: "Order for delivery", Icon: Bike },
] as const;

export type RestaurantLoadStatus = { status: "loading" } | { status: "error"; message: string };

type ModePickerState =
  | { status: "loading" }
  | { status: "error"; message: string; onRetry: () => void }
  | { status: "ready"; onChoose: (type: OrderType) => void };

export function ModePicker({ restaurant, onBack, canManageStudio, state }: {
  restaurant: Restaurant;
  onBack: () => void;
  canManageStudio: boolean;
  state: ModePickerState;
}) {
  return (
    <main className={styles.page}>
      <SelectionHeader canManageStudio={canManageStudio} />
      <div className={`${styles.frame} ${styles.modes}`}>
        <button type="button" className={`${styles.back} mg-back-link`} onClick={onBack}>
          <ArrowLeft size={17} aria-hidden="true" /> Back to restaurants
        </button>
        {state.status === "ready" ? (
          <>
            <div className={`${styles.modeHeading} mg-mode-title`}>
              <h1>How would you like<br /><em>to enjoy {restaurant.name}?</em></h1>
              <p>Choose your experience. You can change this before placing your order.</p>
            </div>
            <div className={styles.modeGrid}>
              {diningOptions.map(({ type, title, detail, action, Icon }) => (
                <button key={type} type="button" className={styles.mode} onClick={() => state.onChoose(type)}>
                  <span className={styles.modeIcon}><Icon size={22} aria-hidden="true" /></span>
                  <strong>{title}</strong>
                  <span className={styles.modeDetail}>{detail}</span>
                  <span className={styles.modeAction}>{action}<ArrowRight size={17} aria-hidden="true" /></span>
                </button>
              ))}
            </div>
            <p className={styles.serviceNote}>
              {restaurant.hasBar ? "Bar menu is available at this restaurant for dine-in." : "This family restaurant does not serve alcohol."}
            </p>
          </>
        ) : (
          <div className={styles.loadPanel}>
            {state.status === "loading" ? (
              <div className={styles.loadingStatus} role="status">
                <span className={styles.modeIcon}><LoaderCircle className={styles.spinner} size={22} aria-hidden="true" /></span>
                <h1>Loading {restaurant.name}…</h1>
              </div>
            ) : (
              <>
                <div role="alert">
                  <h1>Couldn’t load {restaurant.name}</h1>
                  <p>{state.message}</p>
                </div>
                <button type="button" className="mg-btn mg-btn-primary" onClick={state.onRetry}>
                  <RefreshCw size={16} aria-hidden="true" /> Retry
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
