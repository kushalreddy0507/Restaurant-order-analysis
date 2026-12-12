"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowRight, Check, ChefHat, Heart } from "lucide-react";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import { MISE_RECIPE_LIBRARY, type RecipeCategory } from "@/lib/management/recipe-library";
import type { Restaurant } from "@/lib/management/model";
import { dishPhotoCredit, dishPhotoStyle, eventPhotoStyle, merchandisePhotoStyle } from "./dish-photography";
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
  { title: "The Mise Supper Club", type: "SHARED TABLE", detail: "A relaxed multi-course evening built around seasonal dishes and conversation.", note: "Ask your branch about dates and menus." },
  { title: "A Taste of the Season", type: "TASTING EXPERIENCE", detail: "A guided tasting of a few kitchen favourites, with optional drink pairings where available.", note: "Menu and pairing availability vary by location." },
  { title: "Sunday at Mise", type: "LONG LUNCH", detail: "A generous set-menu gathering for friends and family, designed to be enjoyed slowly.", note: "Group sizes and booking times vary by branch." },
  { title: "A Table to Celebrate", type: "PRIVATE OCCASIONS", detail: "A birthday, anniversary or team dinner with a table arranged for your group.", note: "Contact your chosen branch to plan your date." },
];

const categories: Array<"All" | RecipeCategory> = ["All", "Breakfast", "Starters", "Mains", "Plant-based", "Desserts", "Drinks"];

type SuggestionForm = { customerName: string; city: string; recipeName: string; phone: string };

function DishPhotoCredit({ name, className }: { name: string; className: string }) {
  const credit = dishPhotoCredit(name);
  if (!credit) return null;
  return <div className={className}><a href={credit.sourceUrl} target="_blank" rel="noreferrer" title={`${credit.title} · ${credit.creator}`}>Photo: {credit.creator}</a>{credit.licenseUrl ? <a href={credit.licenseUrl} target="_blank" rel="noreferrer" title={credit.license}>{credit.licenseLabel}</a> : <span>{credit.licenseLabel}</span>}</div>;
}

export function CustomerDiscoveryCatalog({ customerName, restaurants, onChooseRestaurant, onSelectBranch }: { customerName: string; restaurants: Restaurant[]; onChooseRestaurant: () => void; onSelectBranch: (restaurant: Restaurant) => void }) {
  const [merchandiseFilter, setMerchandiseFilter] = useState("All");
  const [savedGiftIdeas, setSavedGiftIdeas] = useState<string[]>([]);
  const [recipeSearch, setRecipeSearch] = useState("");
  const [recipeCategory, setRecipeCategory] = useState<"All" | RecipeCategory>("All");
  const [suggestion, setSuggestion] = useState<SuggestionForm>({ customerName, city: "", recipeName: "", phone: "" });
  const [submittingSuggestion, setSubmittingSuggestion] = useState(false);
  const [suggestionFeedback, setSuggestionFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const filteredMerchandise = merchandiseFilter === "All" ? merchandise : merchandise.filter((item) => item.category === merchandiseFilter);
  const filteredRecipes = useMemo(() => {
    const search = recipeSearch.trim().toLowerCase();
    return MISE_RECIPE_LIBRARY.filter((recipe) => (recipeCategory === "All" || recipe.category === recipeCategory)
      && (!search || `${recipe.title} ${recipe.description} ${recipe.restaurantName ?? ""} ${recipe.ingredients.join(" ")}`.toLowerCase().includes(search)));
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
        </div>
      </section>

      <section id="events" className={styles.eventsSection} aria-labelledby="mise-events-title">
        <div className={styles.sectionHeading}>
          <p className={styles.kicker}>02 / GATHER AT MISE</p>
          <h2 id="mise-events-title">Good food makes<br /><em>good occasions.</em></h2>
          <p>Explore the kinds of gatherings Mise can host. Each branch confirms its dates, menu and availability before you book.</p>
        </div>
        <div className={styles.eventGrid}>
          {eventFormats.map(({ title, type, detail, note }, index) => <article className={styles.eventCard} key={title}>
            <div className={styles.eventPhoto} role="img" aria-label={`${title} event photo`} style={eventPhotoStyle(index)}>
              <span className={styles.eventNumber}>0{index + 1}</span>
              <span className={styles.kicker}>{type}</span>
            </div>
            <div className={styles.eventCopy}>
              <h3>{title}</h3><p>{detail}</p><small>{note}</small>
              <button type="button" onClick={onChooseRestaurant}>Choose a branch <ArrowRight size={15} aria-hidden="true" /></button>
            </div>
          </article>)}
        </div>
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
            <div className={styles.recipePhoto} role="group" aria-label={`${recipe.title} photograph`}>
              <span className={styles.recipePhotoImage} role="img" aria-label={`${recipe.title} photo`} style={dishPhotoStyle(recipe.title, recipe.category)} />
              <DishPhotoCredit name={recipe.title} className={styles.photoCreditOverlay} />
            </div>
            <div className={styles.recipeCardHead}><span>{recipe.category}</span><span>{recipe.minutes} min</span></div>
            <h3>{recipe.title}</h3><p>{recipe.description}</p>
            {recipe.menuItemId ? <div className={styles.recipeOrderLink}>
              <span>On the menu at {recipe.restaurantName} · ₹{recipe.menuPrice}</span>
              <button type="button" onClick={() => {
                const branch = restaurants.find((restaurant) => restaurant.name === recipe.restaurantName);
                if (branch) onSelectBranch(branch);
                else onChooseRestaurant();
              }}>Explore this branch menu <ArrowRight size={15} aria-hidden="true" /></button>
            </div> : null}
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
