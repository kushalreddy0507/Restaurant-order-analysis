"use client";

import { ArrowDown, ArrowRight, CalendarDays, ChefHat, Heart, LogOut, ShoppingBag, Sparkles, Utensils } from "lucide-react";
import styles from "./customer-welcome.module.css";

type CustomerWelcomeProps = {
  customerName: string;
  onChooseRestaurant: () => void;
  onLogout: () => void;
};

const discoveries = [
  { title: "Shop the menu", label: "GOOD THINGS TO EAT", copy: "Find much-loved dishes and seasonal picks. Choose a branch to browse its menu and order for collection or delivery.", Icon: ShoppingBag, target: "#shop" },
  { title: "Recipes & ideas", label: "FROM OUR KITCHEN", copy: "Pick up a little inspiration, with simple recipes and thoughtful ideas for the table.", Icon: ChefHat, target: "#recipes" },
  { title: "Events & dining", label: "MAKE A MOMENT", copy: "Settle in for a meal, plan a get-together, or book a table at the Mise restaurant that suits you.", Icon: CalendarDays, target: "#moments" },
  { title: "Favourites & orders", label: "YOUR MISE", copy: "Once you choose a branch, keep your favourites close and follow your orders from one place.", Icon: Heart, target: "#your-mise" },
];

export function CustomerWelcome({ customerName, onChooseRestaurant, onLogout }: CustomerWelcomeProps) {
  const firstName = customerName.trim().split(/\s+/)[0] || "there";

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a className={styles.brand} href="#welcome" aria-label="Mise Studio home">
          <span className={styles.brandMark} aria-hidden="true">m</span>
          <span><strong>mise<span>.</span></strong><small>RESTAURANT STUDIO</small></span>
        </a>
        <nav className={styles.nav} aria-label="Explore Mise">
          <a href="#shop">Shop</a><a href="#recipes">Recipes</a><a href="#moments">Events</a><a href="#your-mise">Your Mise</a>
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
          <p className={styles.eyebrow}>A LITTLE MORE MISE</p>
          <h2 id="discover-title">Find your next <em>favourite.</em></h2>
          <p>Take a look around. Your menu, your table and your Mise favourites are just ahead.</p>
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
        <p className={styles.eyebrow}>YOUR TABLE IS WAITING</p>
        <h2 id="choose-title">Where shall we <em>meet you?</em></h2>
        <p>Choose your Mise restaurant to see its menu, services and everything ready for your visit.</p>
        <button type="button" className={styles.chooseButton} onClick={onChooseRestaurant}>Choose a branch <ArrowRight size={17} aria-hidden="true" /></button>
        <a className={styles.backToTop} href="#welcome">Back to the top <ArrowDown size={14} aria-hidden="true" /></a>
      </section>

      <footer className={styles.footer}><a className={styles.footerBrand} href="#welcome">mise<span>.</span></a><span>Good food, made for sharing.</span><button type="button" onClick={onLogout}>Sign out</button></footer>
    </main>
  );
}
