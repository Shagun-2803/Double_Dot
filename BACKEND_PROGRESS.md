# Double Dot Backend Progress

## Done

- Read-only review of the existing vanilla HTML, CSS, and JavaScript frontend.
- Identified repeated product data and browser-only cart, wishlist, profile, promo, and checkout-draft storage.
- Confirmed that checkout and order features are currently previews, not connected to payment or order services.
- Agreed on Express for the JavaScript backend.
- Agreed to begin with a JSON product catalog, then learn SQLite, and discuss PostgreSQL later when deployment is being considered.
- Agreed that later business rules must be discussed when their implementation stage is reached.
- Copied the project to `C:\Projects\Double_Dot`, outside OneDrive.
- Confirmed Node.js `v24.15.0` and Git `2.50.0.windows.1`.
- Created `.gitignore`, initialized Git, and made the initial commit `8785d1d`.
- Reviewed and created `data/products.json` from the approved draft; image choices remain provisional and undecided values are marked unconfirmed.

## Next

1. Review the proposed `package.json` and `server.js` contents and explanations.
2. After approval, create those backend files and start the read-only API at `GET /api/products`.

## Decisions and why

- **Backend framework: Express.** It is the selected JavaScript framework for learning and building the API.
- **Initial product storage: JSON file.** This keeps the first API slice small and readable.
- **Later database: SQLite.** We will introduce it after the JSON-backed API is understood.
- **Possible deployment database: PostgreSQL.** Revisit this when deployment is being considered.
- **Catalog conflicts:** Do not choose values silently. Preserve all listed product images in an `images` array in this order: `products.js`, then `collections.js`, then `wishlist.js`, skipping duplicates. Use the fuller product name. Treat `home.js` names as display labels. When `products.js` has no colors and `collections.js` does, use the collection colors. Mark other undecided fields as unconfirmed.
- **Discounts:** Store price and original price, not a manually typed percentage label. Calculate the displayed percentage from those prices so a label cannot disagree with the underlying amounts.
- **Later business rules:** Guest checkout, promotions, tax, shipping, payments, and other store policies remain undecided until their stages.

## Open questions

- Which price and original price should be used for `retro-muse`, or should both remain unconfirmed?
- Which colors should be used for `retro-muse`, or should they remain unconfirmed?
- Which other conflicting product fields should be resolved now versus marked unconfirmed?
- Later: guest checkout or accounts; promotion, tax, shipping, and returns rules; payment and shipping providers; stock handling; store administration.

## Glossary

- **Backend:** The server-side part of an application that can provide trusted data and handle business operations.
- **API:** A defined way for one program, such as the frontend, to request information or actions from another.
- **GET:** An HTTP request method used to ask a server for information.
- **JSON:** A text format for structured data.
- **Node.js:** A runtime that lets JavaScript run outside a web browser.
- **Express:** A JavaScript framework for defining server routes and responses.
- **Repository:** A project folder whose change history is tracked by Git.
- **Commit:** A saved snapshot of tracked project changes.
- **SQLite:** A relational database stored in a local file.
- **PostgreSQL:** A relational database server often used by deployed applications.
- **Unconfirmed:** A product field whose correct value has not yet been decided.
