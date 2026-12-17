"use client";

import { useMemo, useState, type FormEvent } from "react";
import Image from "next/image";
import { ArrowRight, Check, ChefHat, Gift, Heart } from "lucide-react";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import { MISE_RECIPE_LIBRARY, type MiseRecipe, type RecipeCategory } from "@/lib/management/recipe-library";
import type { Restaurant } from "@/lib/management/model";
import { dishPhoto, dishPhotoCredit, eventPhotoStyle, merchandisePhotoStyle } from "./dish-photography";
import styles from "./customer-discovery-catalog.module.css";

const merchandise = [
  { name: "Mise Studio T-shirt", category: "Wear", detail: "A relaxed cotton tee with a discreet embroidered Mise mark." },
  { name: "Kitchen apron", category: "Kitchen", detail: "A sturdy cross-back apron with deep pockets for the home cook." },
  { name: "Market tote", category: "Gifts", detail: "A reusable canvas tote for market mornings and takeaway nights." },
  { name: "Mise recipe journal", category: "Kitchen", detail: "A cloth-bound notebook for family recipes and kitchen notes." },
  { name: "Ceramic coffee cup", category: "Gifts", detail: "A hand-finished stoneware cup in the Mise deep-green palette." },
  { name: "Dinner gift card", category: "Gifts", detail: "A thoughtful meal for someone you love; value and availability confirmed by branch." },
];

const eventFormats = [
  { title: "The Mise Supper Club", type: "SHARED TABLE", eventType: "SUPPER_CLUB", detail: "A relaxed multi-course evening built around seasonal dishes and conversation.", note: "Ask your branch about dates and menus." },
  { title: "A Taste of the Season", type: "TASTING EXPERIENCE", eventType: "TASTING", detail: "A guided tasting of a few kitchen favourites, with optional drink pairings where available.", note: "Menu and pairing availability vary by location." },
  { title: "Sunday at Mise", type: "LONG LUNCH", eventType: "LONG_LUNCH", detail: "A generous set-menu gathering for friends and family, designed to be enjoyed slowly.", note: "Group sizes and booking times vary by branch." },
  { title: "A Table to Celebrate", type: "PRIVATE OCCASIONS", eventType: "PRIVATE_DINING", detail: "A birthday, anniversary or team dinner with a table arranged for your group.", note: "Contact your chosen branch to plan your date." },
];

const categories: Array<"All" | RecipeCategory> = ["All", "Breakfast", "Starters", "Mains", "Plant-based", "Desserts", "Drinks"];

type SuggestionForm = { customerName: string; city: string; recipeName: string; phone: string };
type EventForm = { restaurantId: string; eventType: string; occasion: string; date: string; time: string; guestCount: string; notes: string };

function tomorrowKey() {
  const date = new Date(); date.setDate(date.getDate() + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function recipeDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return `${minutes} min`;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
}

function RecipePhoto({ recipe }: { recipe: MiseRecipe }) {
  const photo = dishPhoto(recipe.title);
  if (!photo) return null;
  return (
    <div className={styles.recipePhoto}>
      <Image src={photo} alt={recipe.title} fill unoptimized loading="lazy" />
      <DishPhotoCredit name={recipe.title} className={styles.photoCreditOverlay} />
    </div>
  );
}

function DishPhotoCredit({ name, className }: { name: string; className: string }) {
  const credit = dishPhotoCredit(name);
  if (!credit) return null;
  return <div className={className}><a href={credit.sourceUrl} target="_blank" rel="noreferrer" title={`${credit.title} · ${credit.creator}`}>Photo: {credit.creator}</a>{credit.licenseUrl ? <a href={credit.licenseUrl} target="_blank" rel="noreferrer" title={credit.license}>{credit.licenseLabel}</a> : <span>{credit.licenseLabel}</span>}</div>;
}

type BranchSelection = {
  restaurants: Restaurant[];
  onSelectBranch: (restaurant: Restaurant, dish?: string) => void;
};

function RecipeOrderLink({ recipe, restaurants, onSelectBranch }: BranchSelection & { recipe: MiseRecipe }) {
  const [branchId, setBranchId] = useState("");
  const choices = recipe.offers.flatMap(({ restaurantId, price }) => {
    const branch = restaurants.find((restaurant) => restaurant.id === restaurantId);
    return branch ? [{ branch, price }] : [];
  });
  const selected = choices.find(({ branch }) => branch.id === branchId) ?? choices[0];
  if (!selected) return null;
  return (
    <div className={styles.recipeOrderLink}>
      {choices.length > 1 ? (
        <select aria-label={`Branch for ${recipe.title}`} value={selected.branch.id} onChange={(event) => setBranchId(event.target.value)}>
          {choices.map(({ branch, price }) => <option key={branch.id} value={branch.id}>{branch.name} · ₹{price}</option>)}
        </select>
      ) : <span>On the menu at {selected.branch.name} · ₹{selected.price}</span>}
      <button type="button" onClick={() => onSelectBranch(selected.branch, recipe.title)}>
        View dish on menu <ArrowRight size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

export function CustomerDiscoveryCatalog({ customerName, restaurants, onSelectBranch }: BranchSelection & { customerName: string }) {
  const [merchandiseFilter, setMerchandiseFilter] = useState("All");
  const [savedGiftIdeas, setSavedGiftIdeas] = useState<string[]>([]);
  const [recipeSearch, setRecipeSearch] = useState("");
  const [recipeCategory, setRecipeCategory] = useState<"All" | RecipeCategory>("All");
  const [suggestion, setSuggestion] = useState<SuggestionForm>({ customerName, city: "", recipeName: "", phone: "" });
  const [submittingSuggestion, setSubmittingSuggestion] = useState(false);
  const [suggestionFeedback, setSuggestionFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const [eventRequest, setEventRequest] = useState<EventForm>({ restaurantId: restaurants[0]?.id ?? "", eventType: "PRIVATE_DINING", occasion: "", date: tomorrowKey(), time: "19:00", guestCount: "12", notes: "" });
  const [eventBusy, setEventBusy] = useState(false);
  const [eventFeedback, setEventFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const [giftRequest, setGiftRequest] = useState({ amount: "1000", recipientName: "", recipientEmail: "", message: "" });
  const [giftBusy, setGiftBusy] = useState(false);
  const [giftFeedback, setGiftFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const filteredMerchandise = merchandiseFilter === "All" ? merchandise : merchandise.filter((item) => item.category === merchandiseFilter);
  const filteredRecipes = useMemo(() => {
    const search = recipeSearch.trim().toLowerCase();
    return MISE_RECIPE_LIBRARY.filter((recipe) => (recipeCategory === "All" || recipe.category === recipeCategory)
      && (!search || `${recipe.title} ${recipe.description} ${recipe.offers.map((offer) => offer.restaurantName).join(" ")} ${recipe.ingredients.join(" ")}`.toLowerCase().includes(search)));
  }, [recipeCategory, recipeSearch]);

  async function submitSuggestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittingSuggestion(true);
    setSuggestionFeedback(null);
    try {
      await apiClient.post("/recipe-suggestions", suggestion);
      setSuggestionFeedback({ kind: "success", message: "Your recipe suggestion has been saved. Thank you for sharing it with Mise." });
      setSuggestion((current) => ({ ...current, city: "", recipeName: "", phone: "" }));
    } catch (error) {
      setSuggestionFeedback({ kind: "error", message: apiErrorMessage(error, "We couldn’t save your suggestion. Please try again.") });
    } finally {
      setSubmittingSuggestion(false);
    }
  }

  function updateSuggestion(field: keyof SuggestionForm, value: string) {
    setSuggestionFeedback(null);
    setSuggestion((current) => ({ ...current, [field]: value }));
  }

  function toggleGiftIdea(name: string) {
    setSavedGiftIdeas((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);
  }

  async function submitEventRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setEventBusy(true); setEventFeedback(null);
    try {
      await apiClient.post("/events/bookings", { ...eventRequest, guestCount: Number(eventRequest.guestCount) });
      setEventFeedback({ kind: "success", message: "Your event request is with the Mise team. We’ll confirm availability in your account." });
      setEventRequest((current) => ({ ...current, occasion: "", notes: "" }));
    } catch (error) { setEventFeedback({ kind: "error", message: apiErrorMessage(error, "We couldn’t send your event request. Please try again.") }); }
    finally { setEventBusy(false); }
  }

  async function submitGiftCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setGiftBusy(true); setGiftFeedback(null);
    try {
      const { data } = await apiClient.post<{ message: string }>("/gift-cards", { ...giftRequest, amount: Number(giftRequest.amount) });
      setGiftFeedback({ kind: "success", message: data.message });
      setGiftRequest((current) => ({ ...current, recipientName: "", recipientEmail: "", message: "" }));
    } catch (error) { setGiftFeedback({ kind: "error", message: apiErrorMessage(error, "We couldn’t create that gift card request.") }); }
    finally { setGiftBusy(false); }
  }

  return (
    <>
      <section id="shop" className={styles.shopSection} aria-labelledby="mise-shop-title">
        <div className={styles.sectionIntro}>
          <p className={styles.kicker}>01 / THE MISE MARKET</p>
          <h2 id="mise-shop-title">Little things for<br /><em>the Mise fan.</em></h2>
          <p>Explore a preview of branded pieces and thoughtful gifts for the table. Save the ideas you like; pricing and ordering will be confirmed when the Mise shop opens.</p>
          <span className={styles.previewNote}>MERCHANDISE PREVIEW · PRICES TO BE CONFIRMED</span>
        </div>
        <div className={styles.catalogArea}>
          <div className={styles.filterRow} aria-label="Filter merchandise">
            {["All", "Wear", "Kitchen", "Gifts"].map((filter) => <button key={filter} type="button" className={merchandiseFilter === filter ? styles.activeFilter : ""} onClick={() => setMerchandiseFilter(filter)} aria-pressed={merchandiseFilter === filter}>{filter}</button>)}
            {savedGiftIdeas.length ? <span className={styles.savedCount}><Heart size={14} fill="currentColor" /> {savedGiftIdeas.length} saved</span> : null}
          </div>
          <div className={styles.productGrid}>
            {filteredMerchandise.map(({ name, category, detail }) => {
              const saved = savedGiftIdeas.includes(name);
              const photoIndex = merchandise.findIndex((item) => item.name === name);
              return <article className={styles.productCard} key={name}>
                <div className={styles.productArt} role="img" aria-label={`${name} product photo`} style={merchandisePhotoStyle(photoIndex)}><span className={styles.productCategory}>{category}</span></div>
                <div className={styles.productInfo}><h3>{name}</h3><p>{detail}</p><button type="button" onClick={() => toggleGiftIdea(name)} aria-pressed={saved}>{saved ? <><Check size={15} /> Saved for later</> : <><Heart size={15} /> Save gift idea</>}</button></div>
              </article>;
            })}
          </div>
          <div className={styles.giftCardPanel}>
            <div><span className={styles.kicker}>A MEAL TO REMEMBER</span><h3>Give them a seat at Mise.</h3><p>Request a digital gift card. The Mise team confirms payment, then your active code appears in Your Mise.</p></div>
            <form onSubmit={(event) => void submitGiftCard(event)}>
              <label>Gift value<select value={giftRequest.amount} onChange={(event) => setGiftRequest({ ...giftRequest, amount: event.target.value })}><option value="500">₹500</option><option value="1000">₹1,000</option><option value="2000">₹2,000</option><option value="5000">₹5,000</option><option value="10000">₹10,000</option></select></label>
              <label>Recipient name<input required minLength={2} maxLength={100} value={giftRequest.recipientName} onChange={(event) => setGiftRequest({ ...giftRequest, recipientName: event.target.value })} placeholder="Who is it for?" /></label>
              <label>Email (optional)<input type="email" maxLength={160} value={giftRequest.recipientEmail} onChange={(event) => setGiftRequest({ ...giftRequest, recipientEmail: event.target.value })} placeholder="Their email address" /></label>
              <label className={styles.giftMessage}>A note for them<textarea maxLength={240} value={giftRequest.message} onChange={(event) => setGiftRequest({ ...giftRequest, message: event.target.value })} placeholder="A little message to go with it" /></label>
              <button className={styles.submitButton} type="submit" disabled={giftBusy}>{giftBusy ? "Sending request…" : "Request a gift card"}<Gift size={15} /></button>
              {giftFeedback ? <p className={giftFeedback.kind === "success" ? styles.successMessage : styles.errorMessage} role={giftFeedback.kind === "success" ? "status" : "alert"}>{giftFeedback.message}</p> : null}
            </form>
          </div>
        </div>
      </section>

      <section id="events" className={styles.eventsSection} aria-labelledby="mise-events-title">
        <div className={styles.sectionHeading}>
          <p className={styles.kicker}>02 / GATHER AT MISE</p>
          <h2 id="mise-events-title">Good food makes<br /><em>good occasions.</em></h2>
          <p>Explore the kinds of gatherings Mise can host. Each branch confirms its dates, menu and availability before you book.</p>
        </div>
        <div className={styles.eventGrid}>
          {eventFormats.map(({ title, type, eventType, detail, note }, index) => <article className={styles.eventCard} key={title}>
            <div className={styles.eventPhoto} role="img" aria-label={`${title} event photo`} style={eventPhotoStyle(index)}>
              <span className={styles.eventNumber}>0{index + 1}</span>
              <span className={styles.kicker}>{type}</span>
            </div>
            <div className={styles.eventCopy}>
              <h3>{title}</h3><p>{detail}</p><small>{note}</small>
              <button type="button" onClick={() => { setEventRequest((current) => ({ ...current, eventType, occasion: current.occasion || title })); document.getElementById("event-request")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>Plan this event <ArrowRight size={15} aria-hidden="true" /></button>
            </div>
          </article>)}
        </div>
        <form className={styles.eventRequest} id="event-request" onSubmit={(event) => void submitEventRequest(event)}>
          <div><span className={styles.kicker}>A NOTE TO YOUR MISE HOST</span><h3>Tell us what you’re planning.</h3><p>Choose a branch and send a request. A Mise host will confirm the date and details in Your Mise.</p></div>
          <div className={styles.eventFields}>
            <label>Branch<select required value={eventRequest.restaurantId} onChange={(event) => setEventRequest({ ...eventRequest, restaurantId: event.target.value })}><option value="">Choose a branch</option>{restaurants.map((restaurant) => <option value={restaurant.id} key={restaurant.id}>{restaurant.name} · {restaurant.city}</option>)}</select></label>
            <label>Experience<select value={eventRequest.eventType} onChange={(event) => setEventRequest({ ...eventRequest, eventType: event.target.value })}>{eventFormats.map((format) => <option key={format.eventType} value={format.eventType}>{format.title}</option>)}</select></label>
            <label>Occasion<input required minLength={2} maxLength={100} value={eventRequest.occasion} onChange={(event) => setEventRequest({ ...eventRequest, occasion: event.target.value })} placeholder="Birthday, family dinner…" /></label>
            <label>Date<input required type="date" min={tomorrowKey()} value={eventRequest.date} onChange={(event) => setEventRequest({ ...eventRequest, date: event.target.value })} /></label>
            <label>Preferred time<input required type="time" value={eventRequest.time} onChange={(event) => setEventRequest({ ...eventRequest, time: event.target.value })} /></label>
            <label>Guests<input required type="number" min={2} max={200} value={eventRequest.guestCount} onChange={(event) => setEventRequest({ ...eventRequest, guestCount: event.target.value })} /></label>
            <label className={styles.eventNotes}>Notes for the host<textarea maxLength={700} value={eventRequest.notes} onChange={(event) => setEventRequest({ ...eventRequest, notes: event.target.value })} placeholder="Menu preferences, seating, or anything we should know" /></label>
          </div>
          <button className={styles.submitButton} type="submit" disabled={eventBusy || !restaurants.length}>{eventBusy ? "Sending request…" : "Send event request"}<ArrowRight size={16} /></button>
          {eventFeedback ? <p className={eventFeedback.kind === "success" ? styles.successMessage : styles.errorMessage} role={eventFeedback.kind === "success" ? "status" : "alert"}>{eventFeedback.message}</p> : null}
        </form>
      </section>

      <section id="recipes" className={styles.recipesSection} aria-labelledby="recipe-library-title">
        <div className={styles.sectionHeading}>
          <p className={styles.kicker}>03 / THE MISE KITCHEN</p>
          <h2 id="recipe-library-title">A recipe for<br /><em>every kind of day.</em></h2>
          <p>Search the Mise kitchen collection for breakfasts, small plates, mains, plant-based dishes, desserts and drinks.</p>
          <span className={styles.recipeCount}>{MISE_RECIPE_LIBRARY.length} recipes in the collection</span>
        </div>
        <div className={styles.recipeTools}>
          <label className={styles.searchLabel}>Search recipes<input type="search" value={recipeSearch} onChange={(event) => setRecipeSearch(event.target.value)} placeholder="Try tomato, chocolate or ginger" /></label>
          <div className={styles.filterRow} aria-label="Filter recipes by category">
            {categories.map((category) => <button key={category} type="button" className={recipeCategory === category ? styles.activeFilter : ""} onClick={() => setRecipeCategory(category)} aria-pressed={recipeCategory === category}>{category}</button>)}
          </div>
        </div>
        {filteredRecipes.length ? <div className={styles.recipeGrid}>
          {filteredRecipes.map((recipe) => <article className={styles.recipeCard} key={recipe.id}>
            <RecipePhoto recipe={recipe} />
            <div className={styles.recipeCardHead}><span>{recipe.category}</span><span>{recipeDuration(recipe.minutes)}</span></div>
            <h3>{recipe.title}</h3><p>{recipe.description}</p>
            <RecipeOrderLink recipe={recipe} restaurants={restaurants} onSelectBranch={onSelectBranch} />
            <details><summary>Ingredients &amp; method</summary><strong>Ingredients</strong><ul>{recipe.ingredients.map((ingredient) => <li key={ingredient}>{ingredient}</li>)}</ul><strong>Method</strong><ol>{recipe.method.map((step) => <li key={step}>{step}</li>)}</ol></details>
          </article>)}
        </div> : <p className={styles.noRecipes}>No recipes match that search. Try another ingredient or choose “All”.</p>}

        <div className={styles.suggestionPanel} id="recipe-suggestion">
          <div className={styles.suggestionIntro}><span className={styles.suggestionIcon}><ChefHat size={22} aria-hidden="true" /></span><p className={styles.kicker}>YOUR IDEA BELONGS HERE</p><h3>Suggest a recipe<br /><em>for the Mise kitchen.</em></h3><p>Have a dish you’d love to see? Send us the recipe idea and we’ll add it to the Mise suggestion list.</p></div>
          <form className={styles.suggestionForm} onSubmit={(event) => void submitSuggestion(event)}>
            <label>Customer name<input required name="customerName" autoComplete="name" minLength={2} maxLength={100} value={suggestion.customerName} onChange={(event) => updateSuggestion("customerName", event.target.value)} /></label>
            <label>City<input required name="city" autoComplete="address-level2" minLength={2} maxLength={100} value={suggestion.city} onChange={(event) => updateSuggestion("city", event.target.value)} placeholder="Your city" /></label>
            <label className={styles.wideField}>Recipe name<input required name="recipeName" minLength={3} maxLength={140} value={suggestion.recipeName} onChange={(event) => updateSuggestion("recipeName", event.target.value)} placeholder="What should we make?" /></label>
            <label className={styles.wideField}>Phone number<input required name="phone" type="tel" autoComplete="tel" inputMode="tel" pattern={"\\+?[0-9\\s().-]{7,24}"} title="Use 7–24 digits, spaces or phone symbols." maxLength={24} value={suggestion.phone} onChange={(event) => updateSuggestion("phone", event.target.value)} placeholder="Include country code if needed" /></label>
            <p className={styles.privacyNote}>Your phone number will only be stored with this suggestion so Mise can follow up if needed.</p>
            <button className={styles.submitButton} type="submit" disabled={submittingSuggestion}>{submittingSuggestion ? "Sending suggestion…" : "Send recipe suggestion"}<ArrowRight size={16} aria-hidden="true" /></button>
            {suggestionFeedback ? <p className={suggestionFeedback.kind === "success" ? styles.successMessage : styles.errorMessage} role={suggestionFeedback.kind === "success" ? "status" : "alert"}>{suggestionFeedback.message}</p> : null}
          </form>
        </div>
      </section>
    </>
  );
}
