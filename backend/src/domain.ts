export const redirect =
  "I'm here to help you find and order food! What are you craving today?";

// Stop clear topic changes before opening an MCP transport, including during a cart edit.
export function outsideFood(message: string) {
  const text = message.normalize("NFKC").toLowerCase();
  const unrelated =
    /\b(black holes?|astrophysics|astronomy|cosmology|quantum physics|galaxies|planets?|solar system|gravity|coding|javascript|typescript|python|programming|algorithms?|debug|sql|html|politics|political|elections?|presidents?|prime minister|celebrit(?:y|ies)|bollywood|hollywood|actors?|actresses|filmography|cricket|stock market|cryptocurrency|weather|horoscope|sports|football|basketball|space travel|space exploration|capital of|movie plot|world war|calculus|algebra)\b/;
  const otherTask =
    /\b(write|generate|explain|solve|build|debug|teach|fix|run)\b.{0,60}\b(code|script|software|website|program|equation|poem|essay)\b/;
  const biography =
    /\b(who is|who was|biography of|what is the net worth of|how old is)\s+\p{L}+\s+\p{L}+/iu;
  const food =
    /\b(order|meal|restaurant|appetite|food|snacks?|lunch|dinner|breakfast|cake|snacking|taste|vegetables?|ingredients?|sugar|carbs|fats|fibre|fiber|vitamins?|fruit|drinks?|tea|coffee|chocolate|cheese|bread|milk|dal|roti|chicken|pasta|soups?|salads?|recipes?|menus?|cook|eat|dishes|dish|calories|protein|nutrition|diet|dietary|allergies|vegetarian|vegan|pizza|biryani|curry|dosa|burger|dessert|cuisine|rice|spicy|paneer|hungry|craving|cart|takeaway|delivery|idli|sambar|pav|bhaji|paratha|samosa|naan|noodles?|momos?|vada|puri|khichdi|peanut|gluten|egg|dairy)\b/;
  if (otherTask.test(text)) return true;

  if (
    food.test(text) ||
    /\b(menu|eat|cook|tasty|flavour|flavor|cuisine|allergen|calorie|smoothie|tikka|masala|kebab|bowl|cooking|nutritional|breakfast|indian|italian|chinese|thai|biryani|chutney|veggies|fasting|hydration)\b/.test(
      text,
    )
  )
    return false;
  return unrelated.test(text) || biography.test(message) || /\b[Tt]ell me about\s+\p{Lu}\p{L}+\s+\p{Lu}\p{L}+/u.test(message);
}
