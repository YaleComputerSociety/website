# YCS Website

The Official website for the Yale Computer Society. Built using Next.js with Typescript and Tailwind

## Getting Started

### Requirements

- Install [Visual Studio Code](https://code.visualstudio.com/Download) for the coding environment
- Install the VSCode extension [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) for code styling, syntax checking, and finding problems
- Install Node/npm for managing packages
  - Mac or Linux: Install Node: see [here](https://nodejs.org/en/download/) for downloadable installer.
  - Windows: Install [nvm, node.js, and npm](https://docs.microsoft.com/en-us/windows/nodejs/setup-on-wsl2#install-nvm-nodejs-and-npm). Follow Steps 1 - 9 at the link to the left.

### Running the Website Locally

```bash
npm i  # install dependencies
npm run dev  # run the website on localhost:3000
```

## Deployment

The website is hosted using [Vercel](https://vercel.com/). You can log in using the <yalecomputersociety@gmail.com> account. When you push any code to main, Vercel will automatically apply the new changes and try building the app and deploying it. Because of this, please make sure the website will build correctly BEFORE you push to main.

Locally test a build with:

```bash
npm run build # create the build in the .next/ directory
npm run start # run the build locally
```

After confirming the build runs locally, push your commits to the Github main branch

## Resume bank

Students sign in with their NetID, upload one PDF resume, and choose which sponsors can see it. Each sponsor's contacts sign in with a link we email them, and they only ever see the students who are opted in to that sponsor at that moment.

- **Code:** the rules live in `src/lib/resume-bank/` and the endpoints live in `src/app/api/resume-bank/`. `store.ts` lists every Redis key at the top.
- **Sponsors:** edit `RESUME_SPONSORS` in `src/lib/resume-bank/config.ts`. Removing a sponsor ends its access.
- **Email confirmation:** a student has to click the link we send to their address before they can share with sponsors or get reminders, which stops anyone from entering somebody else's email.
- **Storage:** records go in the same Redis as the blog likes, and the PDFs go in a private Vercel Blob store, which can only be read with the server's token.
- **Emails:** Resend sends the sponsor sign-in links and the reminders. A Vercel Cron job (`vercel.json`) checks once a day, which sends the monthly reminder in the first days of each month and an event reminder three days before any sponsor event a board member has added.
- **Pages:** students use `/resume-bank`, sponsor contacts use `/sponsors/resumes`, and the board uses `/resume-bank/admin`.
- **Board access:** the NetIDs in `RESUME_BANK_ADMINS` can add sponsor contacts and events on the board page.
- **Trying it locally:** run `npm run dev:resume-bank` and open `http://localhost:3210/resume-bank/dev`. That page signs you in as a test student or board member without Yale CAS, and shows every email the site would have sent, so nothing real goes out. It only exists under `next dev` with that script.
- **Env vars:** see `.env.example`. Locally you can leave the Blob, Resend and Redis values empty, because dev falls back to memory, a `.resume-bank-dev/` folder and emails printed in the terminal.

Run the tests with `npm test`.
