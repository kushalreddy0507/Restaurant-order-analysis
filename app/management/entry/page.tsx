import { ArrowDown, ArrowUpRight, Bike, CalendarDays, ChartNoAxesColumn, ShoppingBag, Utensils } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { EntryHeader } from "./EntryHeader";
import { MiseStories } from "./MiseStories";
import styles from "./welcome.module.css";

export const metadata: Metadata = {
  title: "Mise Restaurant Studio | A Table at Mise",
  description: "Book a table, order from your restaurant, explore recipes and dining stories, or open the Mise manager workspace.",
};

const customerEntry = "/management/sign-in";
const managerEntry = "/management/manager-entry";

const diningOptions = [
  { title: "Dine in", description: "Check which tables are free for your date, time, and party size, then reserve one.", action: "Find a table", Icon: Utensils },
  { title: "Takeaway", description: "Order ahead from your restaurant’s menu and pick up your meal when it’s ready.", action: "Order for pickup", Icon: ShoppingBag },
  { title: "Delivery", description: "Order a meal for delivery and follow its progress from your account.", action: "Order for delivery", Icon: Bike },
];

const journal = [
  {
    title: "Make a meal of sharing",
    image: "/mise/stories/shared-table.webp",
    description: "Start with two or three dishes for the table, then order another round once everyone finds a favourite. A mix of fresh, crisp, and slow-cooked dishes gives the table a natural rhythm.",
  },
  {
    title: "A table worth lingering over",
    image: "/mise/stories/table-toast.webp",
    description: "If you’re bringing a group together, pick a time everyone can make and book for the full party. Leave a little room in the evening for dessert, a last drink, or a conversation that keeps going.",
  },
];

const recipes = [
  {
    title: "Lemon and herb potatoes",
    note: "Serves 2 · 40 min",
    ingredients: "400 g baby potatoes, 1 tbsp olive oil, ½ lemon, a handful of parsley, and salt.",
    steps: ["Halve the potatoes and toss with the oil and salt.", "Roast at 220°C for 25–30 minutes, turning once, until crisp and tender.", "Finish with lemon zest, a squeeze of lemon juice, and chopped parsley."],
  },
  {
    title: "Tomato and basil toast",
    note: "Serves 2 · 15 min",
    ingredients: "2 slices of sourdough, 2 ripe tomatoes, 1 garlic clove, 1 tbsp olive oil, a few basil leaves, and salt.",
    steps: ["Dice the tomatoes, season them with oil and salt, and leave them for 5 minutes.", "Toast the sourdough and rub one side with the cut garlic clove.", "Spoon the tomatoes onto the toast and finish with torn basil."],
  },
];

export default function EntryPage() {
  return (
    <div id="home" className={styles.page}>
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <EntryHeader />
      <main id="main-content">
        <section className={styles.hero} aria-labelledby="mise-title">
          <div className={styles.heroPhoto}>
            <Image src="/mise/dining-table-hero.webp" alt="" fill priority unoptimized />
          </div>
          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <h1 id="mise-title">A table<br />at Mise</h1>
              <p>Reserve a table or bring the restaurant home.</p>
              <div className={styles.actions}>
                <Link className={styles.primary} href={customerEntry}>Book a table <ArrowUpRight size={17} aria-hidden="true" /></Link>
                <a className={styles.secondary} href="#about-mise">More details <ArrowDown size={16} aria-hidden="true" /></a>
              </div>
            </div>
          </div>
        </section>

        <MiseStories />

        <section id="shop" className={`${styles.section} ${styles.split}`} aria-labelledby="shop-title">
          <Image className={styles.featurePhoto} src="/mise/kitchen-pass.webp" alt="A chef finishing a dish at the kitchen pass" width={1200} height={800} unoptimized />
          <div>
            <p className={styles.label}>Shop</p>
            <h2 id="shop-title">Order from the menu</h2>
            <p>Pick your restaurant to see its menu, add dishes to your cart, and choose pickup or delivery. Sign in to save favourites and track your order.</p>
            <Link className={styles.textLink} href={customerEntry}>Browse and order <ArrowUpRight size={17} aria-hidden="true" /></Link>
          </div>
        </section>

        <section id="events" className={`${styles.section} ${styles.split} ${styles.photoRight}`} aria-labelledby="events-title">
          <div>
            <p className={styles.label}>Events</p>
            <h2 id="events-title">Get everyone around the table</h2>
            <p>Planning a birthday, a family dinner, or an evening with friends? Choose a restaurant and check the tables available for your party size.</p>
            <Link className={styles.textLink} href={customerEntry}><CalendarDays size={17} aria-hidden="true" /> Check table availability</Link>
          </div>
          <Image className={styles.featurePhoto} src="/mise/stories/dinner-party.webp" alt="A group around a candlelit dinner table" width={547} height={365} unoptimized />
        </section>

        <section id="blog" className={styles.section} aria-labelledby="blog-title">
          <p className={styles.label}>Blog</p>
          <h2 id="blog-title">Around the table</h2>
          <div className={styles.editorialGrid}>
            {journal.map(({ title, image, description }) => (
              <article key={title} className={styles.article}>
                <Image src={image} alt="" width={547} height={365} unoptimized />
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="recipes" className={styles.section} aria-labelledby="recipes-title">
          <p className={styles.label}>Recipes</p>
          <h2 id="recipes-title">From the Mise kitchen</h2>
          <div className={styles.recipeGrid}>
            {recipes.map(({ title, note, ingredients, steps }) => (
              <details key={title} className={styles.recipe}>
                <summary><span><strong>{title}</strong><small>{note}</small></span><span aria-hidden="true" className={styles.expandMark} /></summary>
                <div className={styles.recipeBody}>
                  <h3>Ingredients</h3>
                  <p>{ingredients}</p>
                  <h3>Method</h3>
                  <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
                </div>
              </details>
            ))}
          </div>
        </section>

        <section id="elements" className={styles.section} aria-labelledby="elements-title">
          <p className={styles.label}>Elements</p>
          <h2 id="elements-title">Choose how to dine</h2>
          <div className={styles.serviceGrid}>
            {diningOptions.map(({ title, description, action, Icon }) => (
              <article key={title} className={styles.service}>
                <Icon size={25} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{description}</p>
                <Link className={styles.textLink} href={customerEntry}>{action} <ArrowUpRight size={17} aria-hidden="true" /></Link>
              </article>
            ))}
          </div>
        </section>

        <section id="features" className={`${styles.section} ${styles.manager}`} aria-labelledby="features-title">
          <div>
            <p className={styles.label}>Features</p>
            <h2 id="features-title">Run service with Mise</h2>
            <p>Manage menus, bookings, orders, and payments. See how each location performs through Revenue &amp; Analytics, or try the same workflow with sample data in the manager demo.</p>
          </div>
          <Link className={styles.primary} href={managerEntry}><ChartNoAxesColumn size={19} aria-hidden="true" /> Manager workspace <ArrowUpRight size={17} aria-hidden="true" /></Link>
        </section>
      </main>
      <footer className={styles.footer}>
        <span>Mise Restaurant Studio</span>
        <a href="#home">Back to top</a>
      </footer>
    </div>
  );
}
