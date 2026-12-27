# Books, shows, podcasts and favorites

Small personal trackers that run in the browser:

- **Booklist** (`books/`): what you've read, want to read, want to reread, the page you stopped on, and whether you own a copy. Series show in reading order.
- **Watchlist** (`watch/`): shows and films, with the episode and time you stopped at.
- **Podcasts** (`podcasts/`): podcasts you listen to or want to try, and the episode you stopped at.
- **Favorites** (`favorites/`): characters and actors, and why you like them. It counts the traits you keep coming back to and shows which of your titles each one is in.

Every book and show can hold links and notes on what happened. There is no build step and nothing to install.

## Run it locally

```bash
npm start
```

Then open http://localhost:8791.

## Put it on GitHub Pages

Push this folder to a repo, then in **Settings > Pages** choose **Deploy from a branch**, `main`, `/ (root)`.

## Use it on more than one device

Lists are saved in the browser. To sync them:

1. Make a second, **private** repo for the lists.
2. Make a [fine-grained token](https://github.com/settings/personal-access-tokens/new) that can reach only that repo, with **Contents: Read and write**.
3. On the site, press **Only on this device** and paste both. Repeat on each device.

The app saves `books.json`, `watch.json`, `podcasts.json` and `favorites.json` there, one commit per save. If two devices change different entries, both are kept; if they change the same entry, the newer edit wins.

The site's code holds none of your entries. A visitor just sees an empty list of their own.

The token is kept in the browser's local storage, which every page on the same `github.io` address can read. That is why it should reach only the lists repo.

## Make it yours

- Series reading orders: `books/series.js`
- Suggested books and podcasts: `shared/ideas.js`
- Colors and type: the top of `shared/app.css`

Book search uses [Open Library](https://openlibrary.org), shows use [TVmaze](https://www.tvmaze.com) (CC BY-SA), films use Wikipedia, and podcasts use Apple's search.

## Tests

```bash
npm test
```
