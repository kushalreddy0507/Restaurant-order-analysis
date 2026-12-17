import SAMPLE_FIXTURE from "./sample-data.json";
import { classicRecipes } from "./classic-recipes";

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

const originalRecipes: RecipeContent[] = [
  { id: "herby-tomato-toast", title: "Herby tomatoes on toast", category: "Breakfast", minutes: 25, description: "Juicy tomatoes, soft cheese and garden herbs over crisp sourdough.", ingredients: ["4 thick sourdough slices", "300 g ripe tomatoes", "2 tbsp olive oil", "1 lemon", "Soft cheese and fresh herbs"], method: ["Toast the sourdough until crisp at the edges.", "Toss chopped tomatoes with olive oil, lemon zest, salt and chopped herbs.", "Spread with soft cheese and spoon the tomatoes over the toast."] },
  { id: "masala-eggs", title: "Masala soft-scrambled eggs", category: "Breakfast", minutes: 15, description: "Soft eggs with warming spice, coriander and buttered toast.", ingredients: ["4 eggs", "1 tbsp butter", "¼ tsp ground cumin", "¼ tsp turmeric", "Coriander and toast"], method: ["Whisk the eggs with cumin, turmeric and a pinch of salt.", "Melt butter over low heat and stir the eggs slowly until just set.", "Finish with coriander and serve straight away with toast."] },
  { id: "lemon-breakfast-potatoes", title: "Lemon breakfast potatoes", category: "Breakfast", minutes: 35, description: "Golden potatoes with lemon, garlic and a little smoked paprika.", ingredients: ["600 g baby potatoes", "2 tbsp olive oil", "2 garlic cloves", "1 tsp smoked paprika", "1 lemon and parsley"], method: ["Halve the potatoes and simmer for 8 minutes, then drain.", "Toss with oil, crushed garlic and paprika; roast at 220°C until golden.", "Squeeze over lemon and scatter with parsley."] },
  { id: "berry-oat-bowl", title: "Warm berry oat bowl", category: "Breakfast", minutes: 12, description: "Creamy oats topped with warm berries, seeds and honey.", ingredients: ["100 g rolled oats", "350 ml milk or oat milk", "150 g mixed berries", "1 tbsp honey", "Pumpkin seeds"], method: ["Simmer the oats with milk and a pinch of salt, stirring until creamy.", "Warm the berries in a small pan until they begin to burst.", "Spoon the berries over the oats and finish with honey and seeds."] },
  { id: "pumpkin-soup", title: "Roasted pumpkin and coconut soup", category: "Starters", minutes: 50, description: "Silky roast pumpkin with coconut, ginger and lime.", ingredients: ["800 g pumpkin", "1 onion", "400 ml coconut milk", "2 cm fresh ginger", "1 lime and vegetable stock"], method: ["Roast pumpkin wedges at 210°C until tender and caramelised.", "Soften onion and ginger, add pumpkin, coconut milk and enough stock to cover.", "Blend until smooth and season with lime juice."] },
  { id: "crispy-cauliflower", title: "Crispy spiced cauliflower", category: "Starters", minutes: 35, description: "Roasted florets with a cool lemon-yoghurt dip.", ingredients: ["1 cauliflower", "2 tbsp olive oil", "1 tsp cumin", "½ tsp paprika", "150 g yoghurt and 1 lemon"], method: ["Break cauliflower into florets and toss with oil, cumin, paprika and salt.", "Roast at 220°C for 25 minutes, turning once.", "Mix yoghurt with lemon zest and serve as a dip."] },
  { id: "mango-corn-salsa", title: "Mango and charred corn salsa", category: "Starters", minutes: 20, description: "Sweet mango, warm corn, lime and fresh chilli.", ingredients: ["1 ripe mango", "2 corn cobs", "1 lime", "½ red onion", "Coriander and mild chilli"], method: ["Char the corn in a hot dry pan, then slice off the kernels.", "Dice the mango and finely chop onion, coriander and chilli.", "Toss everything with lime juice and a pinch of salt."] },
  { id: "garlic-mushrooms", title: "Garlic butter mushrooms", category: "Starters", minutes: 18, description: "Browned mushrooms with thyme and toasted country bread.", ingredients: ["400 g mixed mushrooms", "30 g butter", "2 garlic cloves", "A few thyme sprigs", "Country bread"], method: ["Tear large mushrooms and brown them in a hot pan in batches.", "Add butter, garlic and thyme; toss until fragrant.", "Season and serve on toasted bread."] },
  { id: "lemon-herb-chicken", title: "Lemon and herb roast chicken", category: "Mains", minutes: 65, description: "A simple roast with crisp skin, lemon and rosemary.", ingredients: ["4 chicken thighs", "1 lemon", "2 tbsp olive oil", "2 garlic cloves", "Rosemary and potatoes"], method: ["Heat the oven to 210°C. Rub chicken with oil, salt and pepper.", "Add lemon wedges, garlic, rosemary and potatoes to the tray.", "Roast until the chicken is cooked through and the potatoes are crisp."] },
  { id: "butter-paneer", title: "Tomato butter paneer", category: "Plant-based", minutes: 35, description: "Paneer in a mellow tomato sauce with ginger and warm spices.", ingredients: ["400 g paneer", "400 g chopped tomatoes", "1 onion", "2 tbsp cream or cashew cream", "Garam masala and ginger"], method: ["Brown paneer cubes in a little oil and set aside.", "Cook onion and ginger; add tomatoes and garam masala, then simmer for 15 minutes.", "Blend the sauce, stir in cream and paneer, and warm through."] },
  { id: "miso-salmon", title: "Miso-glazed salmon", category: "Mains", minutes: 25, description: "Sweet-savoury salmon with sesame greens and rice.", ingredients: ["4 salmon fillets", "1½ tbsp white miso", "1 tbsp honey", "1 tsp rice vinegar", "Greens, sesame and rice"], method: ["Mix miso, honey and vinegar, then brush over the salmon.", "Bake at 200°C for 12–15 minutes, until just cooked.", "Serve with steamed rice and greens finished with sesame."] },
  { id: "mushroom-risotto", title: "Wild mushroom risotto", category: "Plant-based", minutes: 40, description: "Creamy rice with browned mushrooms, thyme and parmesan.", ingredients: ["300 g risotto rice", "300 g mushrooms", "1 litre warm stock", "1 small onion", "Thyme and parmesan"], method: ["Brown the mushrooms in a wide pan and set aside.", "Soften onion, stir in rice, then add warm stock a ladle at a time.", "When creamy and tender, fold in mushrooms, thyme and parmesan."] },
  { id: "coconut-chickpea-curry", title: "Coconut chickpea curry", category: "Plant-based", minutes: 30, description: "Chickpeas simmered with coconut, tomato and spinach.", ingredients: ["2 tins chickpeas", "400 ml coconut milk", "200 g spinach", "1 onion", "Curry powder and chopped tomatoes"], method: ["Soften onion with curry powder in a little oil.", "Add tomatoes, chickpeas and coconut milk; simmer for 18 minutes.", "Fold in spinach until wilted and serve with rice."] },
  { id: "lamb-kofta", title: "Lamb kofta with mint yoghurt", category: "Mains", minutes: 35, description: "Spiced lamb skewers with cool mint yoghurt and flatbread.", ingredients: ["500 g minced lamb", "1 tsp cumin", "½ tsp coriander", "150 g yoghurt", "Mint, lemon and flatbreads"], method: ["Mix lamb with cumin, coriander, salt and finely grated onion.", "Shape around skewers and grill or pan-fry until browned and cooked through.", "Stir chopped mint and lemon into yoghurt; serve with warm flatbread."] },
  { id: "roast-veg-grain-bowl", title: "Roast vegetable grain bowl", category: "Plant-based", minutes: 40, description: "Seasonal vegetables, grains and tahini-lemon dressing.", ingredients: ["500 g mixed vegetables", "200 g farro or brown rice", "2 tbsp tahini", "1 lemon", "Olive oil and parsley"], method: ["Roast chopped vegetables with olive oil at 210°C until tender.", "Cook the grains according to the packet instructions.", "Whisk tahini with lemon and water; serve over grains and vegetables."] },
  { id: "crispy-tofu-bowl", title: "Crispy tofu rice bowl", category: "Plant-based", minutes: 35, description: "Golden tofu, crunchy vegetables and sesame-soy dressing.", ingredients: ["400 g firm tofu", "200 g rice", "1 cucumber", "1 carrot", "Soy sauce, sesame oil and sesame seeds"], method: ["Press tofu, cube it and toss with a little cornflour; pan-fry until crisp.", "Cook rice and slice the cucumber and carrot into ribbons.", "Mix soy sauce with sesame oil and serve over the bowl with sesame seeds."] },
  { id: "lemon-dill-orzo", title: "Lemon dill orzo", category: "Mains", minutes: 25, description: "Bright orzo with peas, dill and a little crumbled feta.", ingredients: ["250 g orzo", "150 g peas", "750 ml vegetable stock", "1 lemon", "Dill and feta"], method: ["Simmer orzo in stock, stirring often, until tender.", "Add peas for the final 3 minutes and let the remaining stock turn glossy.", "Finish with lemon zest, dill and feta."] },
  { id: "spinach-feta-pie", title: "Spinach and feta filo pie", category: "Plant-based", minutes: 55, description: "Crisp filo layered around spinach, herbs and salty feta.", ingredients: ["6 filo sheets", "400 g spinach", "200 g feta", "2 eggs", "Dill and olive oil"], method: ["Wilt spinach, cool it and squeeze out excess liquid.", "Mix spinach with crumbled feta, eggs and chopped dill.", "Layer oiled filo in a dish, add filling, fold over and bake at 190°C until crisp."] },
  { id: "tomato-grilled-cheese", title: "Tomato and cheddar toastie", category: "Mains", minutes: 15, description: "A crisp, buttery sandwich with sharp cheddar and tomato relish.", ingredients: ["4 slices sourdough", "150 g mature cheddar", "2 tomatoes", "Butter", "Mustard or tomato chutney"], method: ["Butter the outside of each bread slice.", "Fill with cheddar, sliced tomato and a little mustard or chutney.", "Toast in a pan over medium-low heat, turning until golden and melted."] },
  { id: "cardamom-rice-pudding", title: "Cardamom rice pudding", category: "Desserts", minutes: 45, description: "Slow-cooked rice with cardamom, pistachio and orange.", ingredients: ["100 g pudding rice", "900 ml milk", "3 cardamom pods", "2 tbsp sugar", "Pistachios and orange zest"], method: ["Combine rice, milk, sugar and crushed cardamom in a heavy pan.", "Simmer gently for about 35 minutes, stirring often, until creamy.", "Serve warm or chilled with pistachio and orange zest."] },
  { id: "chocolate-olive-oil-cake", title: "Chocolate olive-oil cake", category: "Desserts", minutes: 55, description: "A tender dark chocolate cake with a glossy olive-oil finish.", ingredients: ["180 g dark chocolate", "120 ml olive oil", "3 eggs", "120 g sugar", "70 g ground almonds"], method: ["Melt chocolate gently and whisk with olive oil.", "Beat eggs and sugar until pale; fold in chocolate and ground almonds.", "Bake in a lined tin at 175°C for 25–30 minutes and cool before slicing."] },
  { id: "apple-crumble", title: "Cinnamon apple crumble", category: "Desserts", minutes: 50, description: "Soft baked apples under a buttery oat and cinnamon topping.", ingredients: ["5 apples", "1 tsp cinnamon", "80 g oats", "80 g flour", "70 g butter and 60 g sugar"], method: ["Slice apples and toss with cinnamon and a spoon of sugar.", "Rub butter into flour, oats and remaining sugar until crumbly.", "Top apples and bake at 190°C for 30–35 minutes until bubbling."] },
  { id: "mango-coconut-sorbet", title: "Mango coconut sorbet", category: "Desserts", minutes: 15, description: "A quick frozen mango treat with coconut and lime.", ingredients: ["500 g frozen mango", "120 ml coconut milk", "1 lime", "1 tbsp maple syrup"], method: ["Blend frozen mango with coconut milk, lime juice and maple syrup.", "Scrape down the sides and blend until smooth.", "Serve immediately as soft sorbet or freeze for a firmer scoop."] },
  { id: "berry-cheesecake-pots", title: "No-bake berry cheesecake pots", category: "Desserts", minutes: 25, description: "Creamy vanilla filling layered with berries and biscuit crumbs.", ingredients: ["200 g cream cheese", "150 ml cream", "2 tbsp icing sugar", "150 g berries", "6 digestive biscuits"], method: ["Crush biscuits and divide between small glasses.", "Whip cream cheese, cream, vanilla and icing sugar until softly thick.", "Layer with berries and chill for at least 1 hour."] },
  { id: "mint-lemonade", title: "Fresh mint lemonade", category: "Drinks", minutes: 10, description: "A bright house-style lemonade with mint and crushed ice.", ingredients: ["4 lemons", "700 ml cold water", "3 tbsp sugar or honey", "A handful of mint", "Ice"], method: ["Dissolve sugar in a little warm water, then cool.", "Stir in lemon juice and the remaining cold water.", "Clap the mint leaves between your hands and add with plenty of ice."] },
  { id: "ginger-spice-tea", title: "Ginger and spice tea", category: "Drinks", minutes: 15, description: "A warming pot with fresh ginger, cinnamon and black tea.", ingredients: ["750 ml water", "4 cm fresh ginger", "1 cinnamon stick", "2 black tea bags", "Milk or honey, optional"], method: ["Simmer sliced ginger and cinnamon in water for 8 minutes.", "Turn off the heat, add tea and steep for 3–4 minutes.", "Strain and serve with milk or honey if you like."] },
  { id: "cucumber-lime-cooler", title: "Cucumber lime cooler", category: "Drinks", minutes: 10, description: "Cucumber, lime and sparkling water for a crisp alcohol-free drink.", ingredients: ["½ cucumber", "2 limes", "500 ml sparkling water", "1 tsp honey", "Mint and ice"], method: ["Blend half the cucumber with lime juice and honey; strain if desired.", "Pour into glasses with thin cucumber ribbons and ice.", "Top with sparkling water and mint."] },
  { id: "spiced-hot-chocolate", title: "Cinnamon hot chocolate", category: "Drinks", minutes: 12, description: "Dark chocolate melted into warm milk with cinnamon.", ingredients: ["600 ml milk", "100 g dark chocolate", "½ tsp cinnamon", "1 tsp sugar, optional", "Cocoa to finish"], method: ["Warm milk with cinnamon until steaming but not boiling.", "Whisk in finely chopped chocolate until smooth.", "Taste, sweeten if needed and serve with a dusting of cocoa."] },
];

const restaurantsById = new Map(SAMPLE_FIXTURE.restaurants.map((restaurant) => [restaurant.id, restaurant]));

function recipeCategory(category: string): RecipeCategory {
  if (category === "Breakfast" || category === "Starters" || category === "Desserts" || category === "Drinks" || category === "Bar") {
    return category === "Bar" ? "Drinks" : category;
  }
  if (category === "Healthy") return "Plant-based";
  return "Mains";
}

function recipeIngredients(description: string, category: string) {
  const components = description.replace(/[.]/g, "")
    .split(/\s*,\s*|\s+(?:with|and|over|in|topped with|finished with|served with)\s+/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3 && part.length <= 58)
    .slice(0, 4);
  const finishing = category === "Drinks" || category === "Bar"
    ? ["Ice, as needed", "Fresh citrus to finish"]
    : category === "Desserts"
      ? ["Butter for the tin or mould", "A pinch of fine salt"]
      : ["Neutral oil or ghee, as needed", "Fine sea salt, to taste"];
  return [...new Set([...components, ...finishing])].slice(0, 6);
}

function menuRecipe(item: typeof SAMPLE_FIXTURE.menuItems[number]): RecipeContent {
  const restaurant = restaurantsById.get(item.restaurantId);
  const category = recipeCategory(item.category);
  const description = item.description ?? `${item.name}, prepared fresh with seasonal ingredients.`;
  const cookingTechnique = description.match(/\b(slow[- ]braised|braised|seared|grilled|roasted|charred|wood[- ]fired|baked|dum[- ]cooked|simmered|stirred|tossed|blended|fermented|smoked|steamed|fried|toasted)\b/i)?.[0];
  const techniqueStep = cookingTechnique
    ? `Cook the main components using the ${cookingTechnique} technique described, checking seasoning as you go.`
    : "Cook or assemble the main components gently, keeping their textures distinct and seasoning to taste.";
  const finishStep = category === "Drinks"
    ? "Add the fresh citrus and ice, shake or stir until chilled, then pour and serve immediately."
    : category === "Desserts"
      ? "Finish with the sauce, fruit or garnish described; allow baked or set desserts to rest before serving."
      : "Prepare the sauce and sides, bring everything together on a warm plate, and finish with the listed herbs or garnish.";
  return {
    id: `menu-${item.id.toLowerCase()}`,
    title: item.name,
    category,
    minutes: item.category === "Drinks" || item.category === "Bar" ? 10 : item.category === "Desserts" ? 45 : /brais|dum|slow-cook/i.test(description) ? 65 : 35,
    description: `${description} A home-cook guide inspired by the ${restaurant?.name ?? "Mise"} menu.`,
    ingredients: recipeIngredients(description, item.category),
    method: [
      `Prepare the ingredients described for ${item.name}; keep sauces and delicate garnishes ready separately.`,
      techniqueStep,
      finishStep,
    ],
  };
}

const premiumMenuRecipes = SAMPLE_FIXTURE.menuItems
  .filter((item) => item.tags.includes("Premium"))
  .map(menuRecipe);

// Keep one set of cooking instructions even when several branches serve a dish.
const offersByTitle = new Map<string, MiseRecipe["offers"]>();
for (const item of SAMPLE_FIXTURE.menuItems) {
  const branch = restaurantsById.get(item.restaurantId);
  if (!branch) continue;
  const offers = offersByTitle.get(item.name) ?? [];
  offers.push({ restaurantId: branch.id, restaurantName: branch.name, price: item.price });
  offersByTitle.set(item.name, offers);
}

export const MISE_RECIPE_LIBRARY: MiseRecipe[] = [...originalRecipes, ...classicRecipes, ...premiumMenuRecipes].map((recipe) => ({
  ...recipe,
  offers: offersByTitle.get(recipe.title) ?? [],
}));
