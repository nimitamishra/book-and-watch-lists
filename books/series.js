// Reading orders you can add in one tap. To add your own series, copy a block.
// `cover` is an Open Library cover id. Page counts vary by edition, so they're left out
// and filled in from your own copy.
export const SERIES = [
  {
    name: "The Folk of the Air",
    author: "Holly Black",
    about: "Jude and Cardan. The Lost Sisters and the illustrated Cardan book are short extras.",
    books: [
      { id: "fota-1", no: 1, title: "The Cruel Prince", year: 2018, cover: 8361789 },
      { id: "fota-1-5", no: 1.5, title: "The Lost Sisters", year: 2018, cover: 10641560, note: "novella, optional" },
      { id: "fota-2", no: 2, title: "The Wicked King", year: 2019, cover: 8361788 },
      { id: "fota-3", no: 3, title: "The Queen of Nothing", year: 2019, cover: 9146990 },
      { id: "fota-3-5", no: 3.5, title: "How the King of Elfhame Learned to Hate Stories", year: 2020, cover: 10527709, note: "illustrated, optional" },
      { id: "fota-4", no: 4, title: "Liar's Rule", year: 2027, releaseDate: "2027-07-27" },
    ],
  },
  {
    name: "The Stolen Heir duology",
    author: "Holly Black",
    about: "Also set in Elfhame, about Oak and Wren. Comes after The Queen of Nothing.",
    books: [
      { id: "stolen-1", no: 1, title: "The Stolen Heir", year: 2023, cover: 13122196 },
      { id: "stolen-2", no: 2, title: "The Prisoner's Throne", year: 2024, cover: 14594863 },
    ],
  },
  {
    name: "Caraval",
    author: "Stephanie Garber",
    about: "Scarlett and Tella. Read this before Once Upon a Broken Heart.",
    books: [
      { id: "caraval-1", no: 1, title: "Caraval", year: 2017, cover: 8738780 },
      { id: "caraval-2", no: 2, title: "Legendary", year: 2018, cover: 9242465 },
      { id: "caraval-3", no: 3, title: "Finale", year: 2019, cover: 8802288 },
      { id: "caraval-4", no: 4, title: "Spectacular", year: 2024, cover: 15089734, note: "holiday novella, optional" },
    ],
  },
  {
    name: "Once Upon a Broken Heart",
    author: "Stephanie Garber",
    about: "Evangeline and Jacks, in the same world as Caraval.",
    books: [
      { id: "ouabh-1", no: 1, title: "Once Upon a Broken Heart", year: 2021, cover: 11427092 },
      { id: "ouabh-2", no: 2, title: "The Ballad of Never After", year: 2022, cover: 12945180 },
      { id: "ouabh-3", no: 3, title: "A Curse for True Love", year: 2023, cover: 13124827 },
      { id: "ouabh-4", no: 4, title: "The Mirror of Infinite Endings", year: 2026, cover: 15201916, note: "companion" },
    ],
  },
];

export const toItems = (series, status, today) =>
  series.books.map((b) => ({
    id: b.id,
    title: b.title,
    creator: series.author,
    year: b.year,
    cover: b.cover ? `https://covers.openlibrary.org/b/id/${b.cover}-M.jpg` : "",
    series: series.name,
    seriesNo: b.no,
    seriesNote: b.note || "",
    releaseDate: b.releaseDate || "",
    // A book that isn't out yet can't have been read.
    status: b.releaseDate > today ? "want" : status,
    times: b.releaseDate > today || status === "want" ? 0 : 1,
  }));
