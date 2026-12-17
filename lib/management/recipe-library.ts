import SAMPLE_FIXTURE from "./sample-data.json";
import { kitchenRecipes } from "./kitchen-recipes";
import { classicRecipes } from "./classic-recipes";
import { harborRecipes } from "./harbor-recipes";
import { saffronRecipes } from "./saffron-recipes";
import { gardenRecipes } from "./garden-recipes";
import { copperRecipes } from "./copper-recipes";

export type RecipeCategory = "Breakfast" | "Starters" | "Mains" | "Plant-based" | "Desserts" | "Drinks";

export type RecipeContent = {
  id: string;
  title: string;
  category: RecipeCategory;
  minutes: number;
  description: string;
  ingredients: string[];
  method: string[];
};

export type MiseRecipe = RecipeContent & {
  offers: { restaurantId: string; restaurantName: string; price: number }[];
};

const restaurantsById = new Map(SAMPLE_FIXTURE.restaurants.map((restaurant) => [restaurant.id, restaurant]));

// Keep one set of cooking instructions even when several branches serve a dish.
const offersByTitle = new Map<string, MiseRecipe["offers"]>();
for (const item of SAMPLE_FIXTURE.menuItems) {
  const branch = restaurantsById.get(item.restaurantId);
  if (!branch) continue;
  const offers = offersByTitle.get(item.name) ?? [];
  offers.push({ restaurantId: branch.id, restaurantName: branch.name, price: item.price });
  offersByTitle.set(item.name, offers);
}

// Use exact menu titles for the existing photo and branch offer lookups.
const recipes = [
  ...kitchenRecipes,
  ...classicRecipes,
  ...harborRecipes,
  ...saffronRecipes,
  ...gardenRecipes,
  ...copperRecipes,
];

export const MISE_RECIPE_LIBRARY: MiseRecipe[] = recipes.map((recipe) => ({
  ...recipe,
  offers: offersByTitle.get(recipe.title) ?? [],
}));
