// Free, keyless lookups. Only the text typed into the search box is sent.
async function json(url) {
  const res = await fetch(url, { referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error("Search isn't responding.");
  return res.json();
}

async function searchBooks(q) {
  const data = await json(
    `https://openlibrary.org/search.json?${new URLSearchParams({ q, limit: "6", fields: "title,author_name,first_publish_year,cover_i,number_of_pages_median" })}`,
  );
  return data.docs.map((d) => ({
    title: d.title,
    creator: (d.author_name || []).slice(0, 2).join(", "),
    year: d.first_publish_year ?? null,
    total: d.number_of_pages_median ?? null,
    cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : "",
  }));
}

async function searchShows(q) {
  const data = await json(`https://api.tvmaze.com/search/shows?${new URLSearchParams({ q })}`);
  return data.slice(0, 5).map(({ show }) => {
    const origin = show.network?.country?.code || show.webChannel?.country?.code;
    const korean = show.language === "Korean" || origin === "KR";
    return {
      tvmaze: show.id,
      title: show.name,
      creator: show.network?.name || show.webChannel?.name || "",
      year: Number(show.premiered?.slice(0, 4)) || null,
      type: show.genres?.includes("Anime") ? "Anime" : korean && show.type === "Scripted" ? "K-drama" : "Show",
      cover: show.image?.medium || "",
    };
  });
}

async function searchFilms(q) {
  const data = await json(
    `https://en.wikipedia.org/w/api.php?${new URLSearchParams({
      action: "query", format: "json", origin: "*", generator: "search", gsrsearch: `${q} film`, gsrlimit: "8",
      prop: "pageimages|description", piprop: "thumbnail", pithumbsize: "300", pilicense: "any",
    })}`,
  );
  return Object.values(data.query?.pages || {})
    .filter((p) => /\bfilm\b/i.test(p.description || "") && !/series|franchise|list/i.test(p.description))
    .sort((a, b) => a.index - b.index)
    .slice(0, 4)
    .map((p) => ({
      title: p.title.replace(/ \([^)]*film\)$/, ""),
      creator: p.description.match(/ by (.+)$/)?.[1] || "",
      year: Number(p.description.match(/\b(19|20)\d{2}\b/)?.[0]) || null,
      type: "Movie",
      cover: p.thumbnail?.source || "",
    }));
}

async function searchPodcasts(q) {
  const data = await json(`https://itunes.apple.com/search?${new URLSearchParams({ media: "podcast", limit: "6", term: q })}`);
  return data.results.map((p) => ({
    title: p.collectionName,
    creator: p.artistName || "",
    cover: p.artworkUrl600 || "",
    links: p.collectionViewUrl ? [{ label: "Apple Podcasts", url: p.collectionViewUrl.split("?")[0] }] : [],
  }));
}

export async function search(kind, q) {
  if (kind === "podcasts") return searchPodcasts(q);
  if (kind === "books") return searchBooks(q);
  const results = await Promise.allSettled([searchShows(q), searchFilms(q)]);
  if (results.every((r) => r.status === "rejected")) throw results[0].reason;
  return results.flatMap((r) => r.value || []);
}

// Episode count of the first season, which for most K-dramas is the whole show.
export async function episodeCount(tvmazeId) {
  const eps = await json(`https://api.tvmaze.com/shows/${tvmazeId}/episodes`);
  const first = eps[0]?.season;
  return eps.filter((e) => e.season === first).length || null;
}

export async function searchActors(q) {
  const data = await json(`https://api.tvmaze.com/search/people?${new URLSearchParams({ q })}`);
  return data.slice(0, 6).map(({ person }) => ({
    tvmaze: person.id, name: person.name, image: person.image?.medium || "",
    detail: [person.country?.name, person.birthday?.slice(0, 4)].filter(Boolean).join(", "),
  }));
}

export async function actorWorks(id) {
  const credits = await json(`https://api.tvmaze.com/people/${id}/castcredits?embed=show`);
  return credits.map((c) => c._embedded?.show?.name).filter(Boolean);
}

// Type a show, pick a character from its cast.
export async function searchCharacters(q) {
  const [hit] = await json(`https://api.tvmaze.com/search/shows?${new URLSearchParams({ q })}`);
  if (!hit) return [];
  const cast = await json(`https://api.tvmaze.com/shows/${hit.show.id}/cast`);
  return cast.slice(0, 16).map(({ character, person }) => ({
    name: character.name, playedBy: person.name, from: hit.show.name,
    image: character.image?.medium || person.image?.medium || "",
    detail: `${hit.show.name}, played by ${person.name}`,
  }));
}
