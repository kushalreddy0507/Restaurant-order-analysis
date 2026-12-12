"use client";

import { ArrowDown, ArrowRight, Bike, CalendarDays, ChefHat, Heart, LogOut, MapPin, RefreshCw, ShoppingBag, Sparkles, Utensils } from "lucide-react";
import type { Restaurant } from "@/lib/management/model";
import styles from "./customer-welcome.module.css";

type CustomerWelcomeProps = {
  customerName: string;
  restaurants: Restaurant[];
  branchesLoading: boolean;
  branchLoadError: string;
  onRetryBranches: () => void;
  onChooseRestaurant: () => void;
  onSelectBranch: (restaurant: Restaurant) => void;
  onLogout: () => void;
};

const discoveries = [
  { title: "Shop & order", label: "MENUS · ONLINE ORDERS", copy: "Browse restaurant menus, find seasonal picks and order from your chosen branch.", Icon: ShoppingBag, target: "#shop" },
  { title: "Dine in & reserve", label: "TABLE BOOKINGS", copy: "Choose dine-in and reserve a table for your visit.", Icon: Utensils, target: "#moments" },
  { title: "Takeaway & delivery", label: "ONLINE DINING", copy: "Pick collection or delivery when those services are available at your branch.", Icon: Bike, target: "#moments" },
  { title: "Recipes & ideas", label: "FROM OUR KITCHEN", copy: "Explore simple recipes and inspiration for the table.", Icon: ChefHat, target: "#recipes" },
  { title: "Events & dining", label: "MAKE A MOMENT", copy: "Plan a get-together or find a Mise restaurant for your next occasion.", Icon: CalendarDays, target: "#moments" },
  { title: "Favourites & orders", label: "YOUR MISE", copy: "After choosing a branch, save dishes, see guest favourites and track orders.", Icon: Heart, target: "#your-mise" },
];

export function CustomerWelcome({ customerName, restaurants, branchesLoading, branchLoadError, onRetryBranches, onChooseRestaurant, onSelectBranch, onLogout }: CustomerWelcomeProps) {
  const firstName = customerName.trim().split(/\s+/)[0] || "there";

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a className={styles.brand} href="#welcome" aria-label="Mise Studio home">
          <span className={styles.brandMark} aria-hidden="true">m</span>
          <span><strong>mise<span>.</span></strong><small>RESTAURANT STUDIO</small></span>
        </a>
        <nav className={styles.nav} aria-label="Explore Mise">
          <a href="#shop">Shop</a><a href="#recipes">Recipes</a><a href="#moments">Events</a><a href="#your-mise">Your Mise</a><a href="#choose-restaurant">Branches</a>
        </nav>
        <div className={styles.account}>
          <span>WELCOME, {firstName.toUpperCase()}</span>
          <button type="button" onClick={onLogout}><LogOut size={15} aria-hidden="true" /> Sign out</button>
        </div>
      </header>

      <section className={styles.hero} id="welcome" aria-labelledby="welcome-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><Sparkles size={14} aria-hidden="true" /> MADE FOR EVERY OCCASION</p>
          <h1 id="welcome-title"><span>Welcome to</span><strong>Mise Studio.</strong></h1>
          <p className={styles.heroLine}>Good food. Good company.<br />A place for all the moments in between.</p>
          <p className={styles.heroNote}>Hello, {firstName}. Explore what’s cooking, then choose the restaurant that feels right for you.</p>
          <a className={styles.textLink} href="#discover">Explore the Mise experience <ArrowDown size={17} aria-hidden="true" /></a>
        </div>
        <div className={styles.stage} aria-label="A candlelit Mise dining table" role="img">
          <div className={styles.stageGlow} />
          <div className={styles.stagePhoto} />
          <div className={styles.stageCaption}><span>THE MISE TABLE</span><strong>Gather<br />around.</strong></div>
          <div className={styles.floatingPhoto} aria-hidden="true" />
          <div className={styles.floatingNote}><span>THE GOOD STUFF</span><strong>Made to<br />be shared.</strong><Utensils size={18} aria-hidden="true" /></div>
          <span className={styles.stageIndex}>01 <i /> 04</span>
        </div>
      </section>

      <section className={styles.discover} id="discover" aria-labelledby="discover-title">
        <div className={styles.sectionHeading}>
          <p className={styles.eyebrow}>YOUR MISE · EVERY VISIT</p>
          <h2 id="discover-title">Everything to explore.</h2>
          <p>Here are all the customer options in one place. This welcome and the current branch list return every time you sign in.</p>
        </div>
        <div className={styles.discoveryGrid}>
          {discoveries.map(({ title, label, copy, Icon, target }, index) => (
            <a className={styles.discoveryCard} href={target} key={title}>
              <span className={styles.cardNumber}>0{index + 1}</span>
              <span className={styles.cardIcon}><Icon size={20} aria-hidden="true" /></span>
              <span className={styles.cardLabel}>{label}</span>
              <strong>{title}</strong>
              <span className={styles.cardCopy}>{copy}</span>
              <span className={styles.cardLink}>Take a look <ArrowRight size={15} aria-hidden="true" /></span>
            </a>
          ))}
        </div>
      </section>

      <section className={styles.shopSection} id="shop" aria-labelledby="shop-title">
        <div className={styles.shopPhoto} role="img" aria-label="A beautifully set restaurant table" />
        <div className={styles.shopCopy}>
          <p className={styles.eyebrow}>01 / SHOP THE MENU</p>
          <h2 id="shop-title">Something good<br /><em>is on the table.</em></h2>
          <p>Browse each restaurant’s menu, find customer favourites and order for dine-in, collection or delivery. Menus and availability are shown after you choose a branch.</p>
          <button type="button" className={styles.inlineAction} onClick={onChooseRestaurant}>Find a menu <ArrowRight size={16} aria-hidden="true" /></button>
        </div>
      </section>

      <section className={styles.recipeSection} id="recipes" aria-labelledby="recipes-title">
        <div className={styles.recipeIntro}>
          <p className={styles.eyebrow}>02 / RECIPES &amp; IDEAS</p>
          <h2 id="recipes-title">A little inspiration<br />from the <em>Mise kitchen.</em></h2>
          <p>Good food can start anywhere: a few fresh ingredients, a well-loved recipe, or a table full of friends.</p>
          <span className={styles.recipeStamp}><ChefHat size={17} aria-hidden="true" /> MADE FOR SHARING</span>
        </div>
        <article className={styles.recipeCard}>
          <div className={styles.recipePhoto} role="img" aria-label="Fresh ingredients ready to cook" />
          <div className={styles.recipeDetails}>
            <span className={styles.cardLabel}>A SIMPLE SEASONAL PLATE · 25 MIN</span>
            <h3>Herby tomatoes on toast</h3>
            <p>Toast thick slices of sourdough. Toss ripe tomatoes with olive oil, lemon, sea salt and chopped herbs, then spoon over the warm bread with a little soft cheese.</p>
            <span className={styles.recipeMeta}>Sourdough <i /> Ripe tomatoes <i /> Fresh herbs</span>
          </div>
        </article>
      </section>

      <section className={styles.momentsSection} id="moments" aria-labelledby="moments-title">
        <div className={styles.momentsPhoto} role="img" aria-label="A warm restaurant dining room" />
        <div className={styles.momentsCopy}>
          <p className={styles.eyebrow}>03 / EVENTS &amp; DINING</p>
          <h2 id="moments-title">Make room<br />for a <em>good moment.</em></h2>
          <p>Catch up over dinner, make a celebration of it, or find your favourite seat. Choose a branch to see the available dine-in and online options.</p>
          <div className={styles.experienceList}><span><Utensils size={16} /> Dine in</span><span><ShoppingBag size={16} /> Takeaway</span><span><ArrowRight size={16} /> Delivery</span></div>
        </div>
      </section>

      <section className={styles.personalSection} id="your-mise" aria-labelledby="your-mise-title">
        <div className={styles.personalIcon}><Heart size={24} aria-hidden="true" /></div>
        <p className={styles.eyebrow}>04 / YOUR MISE</p>
        <h2 id="your-mise-title">Made personal, <em>one visit at a time.</em></h2>
        <p>After choosing a restaurant, you can save favourite dishes, see what guests love, and keep an eye on your orders.</p>
        <div className={styles.personalLinks}><span><Heart size={15} /> Your favourites</span><span><Sparkles size={15} /> Guest favourites</span><span><ShoppingBag size={15} /> Order updates</span></div>
      </section>

      <section className={styles.chooseSection} id="choose-restaurant" aria-labelledby="choose-title">
        <p className={styles.eyebrow}>YOUR MISE LOCATIONS</p>
        <h2 id="choose-title">Choose your <em>branch.</em></h2>
        <p>These locations are refreshed when you sign in. Choose one to continue to its dine-in, takeaway and delivery options.</p>
        {!branchesLoading && !branchLoadError && restaurants.length > 0 ? <p className={styles.branchCount}>{restaurants.length} {restaurants.length === 1 ? "branch" : "branches"} available</p> : null}
        {branchesLoading ? (
          <div className={styles.branchStatus} role="status">Loading current Mise locations…</div>
        ) : branchLoadError ? (
          <div className={styles.branchStatus} role="alert"><span>{branchLoadError}</span><button type="button" className={styles.retryButton} onClick={onRetryBranches}><RefreshCw size={15} aria-hidden="true" /> Retry branches</button></div>
        ) : restaurants.length ? (
          <div className={styles.branchGrid}>
            {restaurants.map((restaurant) => (
              <button type="button" className={styles.branchCard} key={restaurant.id} onClick={() => onSelectBranch(restaurant)}>
                <span className={styles.branchMark} aria-hidden="true">{restaurant.mark}</span>
                <span className={styles.branchCopy}><strong>{restaurant.name}</strong><small><MapPin size={14} aria-hidden="true" /> {restaurant.city}</small>{restaurant.description ? <span>{restaurant.description}</span> : null}</span>
                <ArrowRight className={styles.branchArrow} size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          <p className={styles.branchStatus}>There are no Mise branches available right now.</p>
        )}
        <button type="button" className={styles.chooseButton} onClick={onChooseRestaurant}>Open branch selector <ArrowRight size={17} aria-hidden="true" /></button>
        <a className={styles.backToTop} href="#welcome">Back to the top <ArrowDown size={14} aria-hidden="true" /></a>
      </section>

      <footer className={styles.footer}><a className={styles.footerBrand} href="#welcome">mise<span>.</span></a><span>Good food, made for sharing.</span><button type="button" onClick={onLogout}>Sign out</button></footer>
    </main>
  );
}
