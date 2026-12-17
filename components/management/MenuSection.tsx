"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Search, SlidersHorizontal, Sparkles, Wine } from "lucide-react";
import type { MenuItem } from "@/lib/management/model";
import { apiClient } from "@/lib/management/api-client";
import { ItemCard, Panel, VegLegend } from "./ManagementShared";

export type MenuView = "menu" | "customer-favourites" | "specials" | "my-favourites";

const VIEW_COPY: Record<MenuView, { eyebrow: string; title: string; subtitle: string }> = {
  menu: { eyebrow: "FRESH FROM THE KITCHEN", title: "Explore the menu", subtitle: "Made with care. Pick what sounds good." },
  "customer-favourites": { eyebrow: "LOVED BY OUR GUESTS", title: "Customer favourites", subtitle: "The dishes that keep finding their way back to the table." },
  specials: { eyebrow: "CHEF'S NOTEBOOK", title: "Restaurant specials", subtitle: "A few personal favourites from our kitchen team." },
  "my-favourites": { eyebrow: "YOUR LITTLE BLACK BOOK", title: "My favourites", subtitle: "All the dishes you saved for next time." },
};

const EMPTY_COPY: Record<MenuView, { title: string; detail: string }> = {
  menu: { title: "No dishes available", detail: "Check back later or choose another restaurant." },
  "customer-favourites": { title: "No customer favourites yet", detail: "Browse the menu to see what’s available." },
  specials: { title: "No specials today", detail: "Browse the full menu for more choices." },
  "my-favourites": { title: "No favourites yet", detail: "Tap the heart on any menu item to save it." },
};

export function MenuSection({ items, query, setQuery, view, soldCounts, favourites, onToggleFavourite, onAdd, hasBar, cart, onRemove, cartTotal, onCheckout, checkoutBusy = false, orderType, hasActiveReservation, customerFavouriteIds, specialItemIds, isCustomer = false }: {
  items: MenuItem[];
  query: string;
  setQuery: (value: string) => void;
  view: MenuView;
  soldCounts: Map<string, number>;
  favourites: string[];
  onToggleFavourite: (itemId: string) => void;
  onAdd: (item: MenuItem) => void;
  hasBar: boolean;
  cart: Record<string, number>;
  onRemove: (itemId: string) => void;
  cartTotal: number;
  onCheckout: () => void;
  checkoutBusy?: boolean;
  orderType: string | null;
  hasActiveReservation: boolean;
  customerFavouriteIds?: string[];
  specialItemIds?: string[];
  isCustomer?: boolean;
}) {

  const [category, setCategory] = useState("All categories");
  const [diet, setDiet] = useState("All dishes");
  const [myPreferences, setMyPreferences] = useState<string[]>([]);
  const [myAllergens, setMyAllergens] = useState<string[]>([]);
  const [useMyPreferences, setUseMyPreferences] = useState(false);
  const [avoidMyAllergens, setAvoidMyAllergens] = useState(false);
  const [priceRange, setPriceRange] = useState("ALL");
  const [bar, setBar] = useState("All");
  const searchInput = useRef<HTMLInputElement>(null);
  const copy = VIEW_COPY[view];
  const hasFilters = Boolean(query.trim()) || category !== "All categories" || diet !== "All dishes" || priceRange !== "ALL" || bar !== "All" || useMyPreferences || avoidMyAllergens;
  const empty = hasFilters ? { title: "No dishes match your filters", detail: "Try a different search or start with the full list." } : EMPTY_COPY[view];
  const categories = useMemo(() => [...new Set(items.map((item) => item.category))].sort(), [items]);
  useEffect(() => {
    if (!isCustomer) return;
    let current = true;
    apiClient.get<{ profile: { dietaryPreferences: string[]; allergens: string[] } }>("/customers/me/profile").then(({ data }) => {
      if (current) { setMyPreferences(data.profile.dietaryPreferences ?? []); setMyAllergens(data.profile.allergens ?? []); }
    }).catch(() => undefined);
    return () => { current = false; };
  }, [isCustomer]);
  const filtered = useMemo(() => {
    let result = [...items];
    if (view === "customer-favourites") {
      result = result.filter((item) => customerFavouriteIds ? customerFavouriteIds.includes(item.id) : item.tags.includes("Customer Favourite")).sort((a, b) => (soldCounts.get(b.id) ?? 0) - (soldCounts.get(a.id) ?? 0));
    }
    if (view === "specials") result = result.filter((item) => specialItemIds ? specialItemIds.includes(item.id) : item.tags.includes("Restaurant Special"));
    if (view === "my-favourites") result = result.filter((item) => favourites.includes(item.id));
    if (query.trim()) result = result.filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase()));
    if (category !== "All categories") result = result.filter((item) => item.category === category);
    if (diet === "Vegetarian") result = result.filter((item) => item.isVeg);
    if (diet === "Non-vegetarian") result = result.filter((item) => !item.isVeg);
    if (["Vegan", "Gluten-free", "Dairy-free", "Jain", "Pescatarian"].includes(diet)) result = result.filter((item) => (item.dietaryTags ?? []).includes(diet));
    if (useMyPreferences && myPreferences.length) result = result.filter((item) => myPreferences.every((preference) => preference === "Vegetarian" ? item.isVeg : preference === "Vegan" ? item.isVeg && (item.dietaryTags ?? []).includes(preference) : (item.dietaryTags ?? []).includes(preference)));
    if (avoidMyAllergens && myAllergens.length) result = result.filter((item) => !(item.allergens ?? []).some((allergen) => myAllergens.some((mine) => mine.toLowerCase() === allergen.toLowerCase())));
    if (priceRange === "UNDER_200") result = result.filter((item) => item.price < 200);
    if (priceRange === "200_400") result = result.filter((item) => item.price >= 200 && item.price <= 400);
    if (priceRange === "OVER_400") result = result.filter((item) => item.price > 400);
    if (bar === "Bar items") result = result.filter((item) => item.isBar);
    if (bar === "Food & non-alcoholic") result = result.filter((item) => !item.isBar);
    return result;
  }, [items, view, soldCounts, favourites, query, category, diet, priceRange, bar, customerFavouriteIds, specialItemIds, useMyPreferences, myPreferences, avoidMyAllergens, myAllergens]);

  function clearFilters() {
    setQuery("");
    setCategory("All categories");
    setDiet("All dishes");
    setUseMyPreferences(false);
    setAvoidMyAllergens(false);
    setPriceRange("ALL");
    setBar("All");
    searchInput.current?.focus();
  }

  return (
    <div className="mg-content-page">
      <div className="mg-page-heading"><div><span className="mg-kicker">{copy.eyebrow}</span><h1>{copy.title}</h1><p>{copy.subtitle}</p></div>{view === "menu" ? <VegLegend /> : <span className="mg-result-count"><Sparkles size={14} /> {filtered.length} dishes</span>}</div>
      <div className="mg-menu-layout">
        <div className="mg-menu-main">
          <Panel className="mg-filter-panel">
            <div className="mg-search-wrap"><Search size={17} /><input ref={searchInput} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search dishes, categories…" aria-label="Search menu" /></div>
            <div className="mg-filters"><label className="mg-filter-select"><SlidersHorizontal size={14} /><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category"><option>All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label className="mg-filter-select"><select value={diet} onChange={(event) => setDiet(event.target.value)} aria-label="Filter by dietary preference"><option>All dishes</option><option>Vegetarian</option><option>Non-vegetarian</option><option>Vegan</option><option>Gluten-free</option><option>Dairy-free</option><option>Jain</option><option>Pescatarian</option></select></label>
              {isCustomer && (myPreferences.length || myAllergens.length) ? <div className="mg-filter-chip-group">{myPreferences.length ? <button type="button" className={useMyPreferences ? "active" : ""} aria-pressed={useMyPreferences} onClick={() => setUseMyPreferences((value) => !value)}>For me</button> : null}{myAllergens.length ? <button type="button" className={avoidMyAllergens ? "active" : ""} aria-pressed={avoidMyAllergens} onClick={() => setAvoidMyAllergens((value) => !value)}>Hide my listed allergens</button> : null}</div> : null}
              <div className="mg-filter-chip-group mg-price-chip-group" aria-label="Price range filter"><button className={priceRange === "ALL" ? "active" : ""} onClick={() => setPriceRange("ALL")}>Any price</button><button className={priceRange === "UNDER_200" ? "active" : ""} onClick={() => setPriceRange("UNDER_200")}>Under ₹200</button><button className={priceRange === "200_400" ? "active" : ""} onClick={() => setPriceRange("200_400")}>₹200–400</button><button className={priceRange === "OVER_400" ? "active" : ""} onClick={() => setPriceRange("OVER_400")}>₹400+</button></div>
              {hasBar ? <label className="mg-filter-select"><Wine size={14} /><select value={bar} onChange={(event) => setBar(event.target.value)} aria-label="Filter bar items"><option>All</option><option>Food & non-alcoholic</option><option>Bar items</option></select></label> : null}
            </div>
          </Panel>
          {isCustomer && avoidMyAllergens && items.some((item) => !item.allergenInfoVerified) ? <Panel className="mg-allergen-note"><strong>Ingredient check</strong><small>Some menu items do not have verified allergen details yet. Please confirm with the branch before ordering.</small></Panel> : null}
          <div className="mg-menu-results-line"><span>{filtered.length} items</span>{hasBar ? <span><Wine size={13} /> Bar dishes are available</span> : <span>Bar items hidden at this restaurant</span>}</div>
          {filtered.length ? <div className="mg-item-grid">{filtered.map((item) => <ItemCard key={item.id} item={item} countSold={view === "customer-favourites" ? soldCounts.get(item.id) ?? 0 : undefined} ribbon={view === "customer-favourites" ? "Customer Favourite" : view === "specials" ? "Chef's Special" : undefined} countInCart={cart[item.id] ?? 0} isFavourite={favourites.includes(item.id)} onToggleFavourite={() => onToggleFavourite(item.id)} onAdd={() => onAdd(item)} onRemove={() => onRemove(item.id)} />)}</div> : <Panel className="mg-empty">
            <span aria-hidden="true">{view === "my-favourites" && !hasFilters ? "♡" : "⌕"}</span>
            <strong>{empty.title}</strong><small>{empty.detail}</small>
            {hasFilters ? <button className="mg-btn mg-btn-ghost mt-3" type="button" onClick={clearFilters}>Clear search and filters</button> : null}
          </Panel>}
        </div>
    <CartPanel items={items} cart={cart} onAdd={onAdd} onRemove={onRemove} total={cartTotal} onCheckout={onCheckout} checkoutBusy={checkoutBusy} orderType={orderType} hasActiveReservation={hasActiveReservation} checkoutLabel="Continue to checkout" />
      </div>
    </div>
  );
}

export function CartPanel({ items, cart, onAdd, onRemove, total, onCheckout, checkoutBusy = false, orderType, hasActiveReservation, giftCardCredit = 0, checkoutLabel = "Continue to checkout" }: {
  items: MenuItem[];
  cart: Record<string, number>;
  onAdd: (item: MenuItem) => void;
  onRemove: (itemId: string) => void;
  total: number;
  onCheckout?: () => void;
  checkoutBusy?: boolean;
  orderType?: string | null;
  hasActiveReservation?: boolean;
  giftCardCredit?: number;
  checkoutLabel?: string;
}) {
  const cartRows = Object.entries(cart).map(([id, quantity]) => ({ item: items.find((item) => item.id === id), quantity })).filter((row): row is { item: MenuItem; quantity: number } => Boolean(row.item));
  const requiresReservation = orderType === "DINE_IN" && !hasActiveReservation;
  return (
    <aside className="mg-cart-panel"><div className="mg-cart-heading"><div><span className="mg-kicker">YOUR SELECTION</span><h2>Current order <span>{cartRows.reduce((sum, row) => sum + row.quantity, 0)}</span></h2></div><span className="mg-cart-bag">⌑</span></div>
      {cartRows.length ? <div className="mg-cart-lines">{cartRows.map(({ item, quantity }) => <div key={item.id} className="mg-cart-line"><span className="mg-cart-emoji">{item.emoji}</span><div className="mg-cart-line-info"><strong>{item.name}</strong><small>₹{item.price} each</small><div className="mg-qty-control"><button onClick={() => onRemove(item.id)} aria-label={`Decrease ${item.name}`}>−</button><span>{quantity}</span><button onClick={() => onAdd(item)} disabled={quantity >= item.stockQuantity} aria-label={`Increase ${item.name}`}>+</button></div></div><b>₹{item.price * quantity}</b></div>)}</div> : <div className="mg-cart-empty"><span aria-hidden="true">🛍️</span><strong>Your cart is empty.</strong><small>Add a dish to start your order.</small></div>}
      <div className="mg-cart-totals"><div><span>Subtotal</span><span>₹{total.toLocaleString("en-IN")}</span></div><div><span>Taxes</span><span>Included</span></div>{giftCardCredit > 0 ? <div><span>Gift card</span><span>−₹{giftCardCredit.toLocaleString("en-IN")}</span></div> : null}<div className="mg-cart-total"><strong>{giftCardCredit > 0 ? "Due now" : "Total"}</strong><strong>₹{Math.max(0, total - giftCardCredit).toLocaleString("en-IN")}</strong></div></div>
      {onCheckout ? <><button className="mg-btn mg-btn-primary mg-checkout" onClick={onCheckout} disabled={!cartRows.length || requiresReservation || checkoutBusy}>{checkoutBusy ? "Sending your order…" : requiresReservation ? "Reserve a table first" : checkoutLabel}<span>₹{Math.max(0, total - giftCardCredit).toLocaleString("en-IN")}</span></button><small className="mg-cart-note">{orderType === "DINE_IN" ? "Order will be sent to your reserved table." : "Your spot in the kitchen queue is confirmed at checkout."}</small></> : <a className="mg-cart-view-orders" href="#orders">View current order <ArrowRight size={14} /></a>}
    </aside>
  );
}
