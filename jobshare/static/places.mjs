// Treat a country code as a word. Avoid matching "us" inside "Australia".
function words(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\b(u|g)\.([skb])\.(?:a\.?)?/g, (_, a, b) => a + b)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const countries = [
  [
    "us|usa|united states|united states of america",
    "new york|nyc|san francisco|seattle|austin|los angeles|san diego|boston|chicago|denver|palo alto|washington dc|atlanta|miami|california",
  ],
  [
    "uk|gb|united kingdom|great britain|england|scotland|wales|northern ireland",
    "london|manchester|edinburgh|bristol|glasgow|birmingham|leeds|oxford|belfast",
  ],
  [
    "germany|deutschland|de",
    "berlin|munich|munchen|hamburg|frankfurt|cologne|koln|dusseldorf|stuttgart",
  ],
  [
    "netherlands|the netherlands|nl|nederland|holland",
    "amsterdam|rotterdam|utrecht|eindhoven|the hague",
  ],
  ["spain|espana", "madrid|barcelona|valencia|malaga"],
  ["france", "paris|lyon|marseille"],
  ["canada", "toronto|montreal|vancouver|ottawa"],
  ["australia", "sydney|melbourne|brisbane"],
  ["ireland", "dublin|galway|cork"],
  ["switzerland|schweiz|suisse", "zurich|geneva|basel"],
  ["portugal", "lisbon|porto"],
  ["poland|polska", "warsaw|krakow|wroclaw"],
].map(([aliases, cities]) => ({
  aliases: aliases.split("|"),
  cities: cities.split("|"),
}));
const contains = (label, query) =>
  (" " + label + " ").includes(" " + query + " ");

export function locationFilter(query) {
  const key = words(query);
  if (!key) return () => true;
  const country = countries.find((c) => c.aliases.includes(key));
  return (place) => {
    const label = words(place);
    if (!country) return contains(label, key);
    // Prefer listed country names over ambiguous city names (London, Canada).
    const explicit = countries.filter((c) =>
      c.aliases.some(
        (a) => (a !== "de" || /\bDE\b/.test(place)) && contains(label, a),
      ),
    );
    if (explicit.length) return explicit.includes(country);
    return country.cities.some((city) => contains(label, city));
  };
}
