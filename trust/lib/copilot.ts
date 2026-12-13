// Local nearest-neighbour retrieval over an editorial catalogue.
// No training on members, earnings predictions or external API calls.
const library = [
  [
    "Tutorials",
    "how tutorial learn tips beginners steps guide lessons teach explain course workshop skills tricks",
    "Show the finished result first, then break the process into three steps.",
    "Offer a printable checklist or a small paid workshop.",
    "Which step would you like me to explain next?",
  ],
  [
    "Food",
    "recipe cooking food dishes kitchen ingredients restaurant bakery baking meal dinner lunch chef cook",
    "Show the dish before listing ingredients. Include quantities and timing.",
    "Package related recipes as a meal plan.",
    "What would you serve with this?",
  ],
  [
    "Style",
    "fashion makeup hair beauty style skincare outfits wardrobe dress clothes styling",
    "Show the final look and name one affordable alternative.",
    "Offer styling sessions or a curated lookbook.",
    "How would you style this differently?",
  ],
  [
    "Music",
    "music artist song guitar sound beat beats recording remix production track album singer dance",
    "Start with the strongest phrase and tell the story behind it.",
    "Offer a licensed download, sample pack or ticket link.",
    "What part stayed with you?",
  ],
  [
    "Business",
    "business sales marketing brand founder freelance client customers startup income money growth",
    "Describe one decision, the result and what you would change.",
    "Offer a consultation or an editable planning template.",
    "What would you try first in your business?",
  ],
  [
    "Technology",
    "ai coding tech technology app software camera review gadget data analytics programming phone",
    "Demonstrate one real use case and share a limitation.",
    "Offer setup help or a downloadable project guide.",
    "What should I test next?",
  ],
  [
    "Travel",
    "travel journey vlog hotel city holiday trip visit destination flight airport",
    "Open on a place, then share a practical detail visitors often miss.",
    "Offer a downloadable itinerary with updated links.",
    "Where would you go first?",
  ],
  [
    "Creative",
    "art creator design photo video content film illustration photography painting drawing editing",
    "Show a work in progress beside the finished piece.",
    "Offer prints, commissions or a behind-the-scenes membership.",
    "What would you like to see behind the scenes?",
  ],
];
export function advise(input: string, platform: string) {
  const words = [...new Set(input.toLowerCase().match(/[a-z0-9]+/g) || [])];
  const top = library
    .map((row) => {
      const keys = row[1].split(" ");
      return {
        row,
        score:
          words.filter((w) => keys.includes(w)).length /
          Math.sqrt(keys.length * Math.max(1, words.length)),
      };
    })
    .sort((a, b) => b.score - a.score)[0];
  const [topic, , tip, offer, question] = top.score ? top.row : library[7];
  const lead = input
    .trim()
    .split(/[.!?\n]/)[0]
    .slice(0, 85);
  const tag = "#" + topic;
  const hook =
    platform === "LinkedIn"
      ? "A closer look at " + lead
      : platform === "YouTube"
        ? "Behind the scenes: " + lead
        : platform === "X"
          ? lead
          : "Let’s talk about " + lead;
  const caption =
    platform === "Community"
      ? input.trim() + "\n\n" + question
      : hook + "\n\n" + question + "\n" + tag;
  return { topic, tip, offer, caption, tag };
}

// Rank the most recent posts using only voluntary in-community interactions.
export function recommend<
  T extends {
    creator: string;
    topic: string;
    liked: number;
    following: number;
    created: number;
  },
>(posts: T[], me: string, now = Date.now()) {
  const interests = new Map<string, number>();
  for (const p of posts)
    if (p.liked) interests.set(p.topic, 1 + (interests.get(p.topic) || 0));
  const score = (p: T) =>
    Math.min(3, interests.get(p.topic) || 0) +
    p.following * 1.5 +
    2 / (1 + Math.max(0, now - p.created) / 86400000) -
    p.liked * 2;
  return posts
    .filter((p) => p.creator !== me)
    .sort((a, b) => score(b) - score(a));
}
