# Expenses Tracker

Know where your money goes. Track income, bills, budgets, savings and receipts, on a computer or as an app on your phone.
In English and Bahasa Melayu, in any currency.

![Dashboard with the balance, income, expenses and charts of the month](docs/images/dashboard.webp)

<p>
  <img src="docs/images/phone-dashboard.webp" width="24%" alt="Dashboard on a phone">
  <img src="docs/images/phone-transactions.webp" width="24%" alt="Transactions on a phone">
  <img src="docs/images/phone-scan.webp" width="24%" alt="Form filled in from a receipt photo">
  <img src="docs/images/phone-dark.webp" width="24%" alt="Dark theme on a phone">
</p>

The names and amounts in the pictures are invented.

- [What it can do](#what-it-can-do)
- [Install it on your phone](#install-it-on-your-phone)
- [How to use it](#how-to-use-it)
- [Install it on your own computer](#install-it-on-your-own-computer)
- [For developers](#for-developers)

## What it can do

- **Scan a receipt:** take a photo, and the amount, date, shop and category are filled in.
- **Monthly bills:** rent, subscriptions and instalments are added by themselves every month.
- **Budgets:** a limit for each category, with a warning before you go over.
- **Savings goals:** see how much to put in each month to reach your target in time.
- **Any currency:** each transaction keeps its own currency and is converted to yours.
- **Many users:** everyone makes their own account. Other users cannot see your data.
- **Your look:** light or dark, and your own colours.

## Install it on your phone

You do not need an app store. Open the address of the app in the browser of your phone. The address must start with `https://`.

**Android (Chrome)**
1. Tap **Install** at the top, and confirm.
2. No question appears? Tap the menu **⋮**, then **Install app** or **Add to Home screen**.

**iPhone (Safari)**
1. Tap the **Share** button.
2. Scroll down and tap **Add to Home Screen**, then **Add**.

The app is now on your home screen. It updates by itself. On a computer, just use the browser.

## How to use it

### 1. Make an account
On the login page, choose **Make an account**, and type a username and a password (at least 6 characters). There is no email,
so remember your password: only the admin can reset it.

![Login page](docs/images/login.webp)

First choose your **base currency** in **Settings**. It cannot be changed after you add data.

### 2. Add what you spend and earn
Open **Transactions** (**History** on a phone) and choose **Add transaction**:

| Tab | For |
| --- | --- |
| Expense | Money spent once, such as lunch |
| Variable | A monthly bill with a different amount each time, such as electricity |
| Income | Money you receive |
| Saving | Money put into or taken out of a savings goal |

**With a receipt:** tap the round **Scan** button on your phone, or **Take photo** in the form. Check the amount before you save.
For a long receipt, add up to 5 photos.

![Transactions of the month](docs/images/transactions.webp)

### 3. Add what repeats every month
In **Fixed**, add your salary, rent, subscriptions and instalments once. On the 1st of each month they appear in your transactions
as **Not paid yet**. Choose **Mark paid** when you have paid. **Only paid items count in your totals.**

![Fixed monthly items and instalments](docs/images/fixed.webp)

### 4. Set budgets
In **Budgets**, choose a category and a limit for each month. You see a warning at 80%, and again when you go over.

![Budgets for each category](docs/images/budgets.webp)

### 5. Save for a goal
In **Savings**, make a goal with a target and a date if you like. **Put in** lowers your balance, but is not counted as spending.

![Savings goals](docs/images/savings.webp)

### 6. See the month
The **Dashboard** (**Home** on a phone) shows your balance, where the money went, and how this month compares with the last.
The clipboard tab on the right edge of every page shows the bills that are still due.

![Dashboard in the dark theme](docs/images/dashboard-dark.webp)

### Good to know
- **Help:** the **?** next to the title of a page explains how that page works.
- **Language and theme:** at the top of every page. The last colour circle makes your own theme.
- **Your data in a spreadsheet:** Settings > Export CSV. You can also import one.
- **Password and picture:** tap your picture at the top right.

### For the admin
The first account is the admin. In **Settings** the admin can also:
- add users, reset a password or remove an account
- make a **backup** of everything and download it
- choose the **receipt reader**: *Free* runs on your own server. *AI (Claude)* is more accurate, but sends the photos to Anthropic
  and costs a little for each scan. It needs `ANTHROPIC_API_KEY` in the settings of the server.

## Install it on your own computer

You need [Docker](https://docs.docker.com/get-docker/) with Docker Compose, and Git. The commands are for Linux, or WSL on Windows.

**1. Download it and make the settings**, with random passwords:
```bash
git clone https://github.com/fareezizzudinothman/expenses-management.git
cd expenses-management
cp .env.example .env
cp database/connection/db.env.example database/connection/db.env
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/; s/^APP_UID=.*/APP_UID=$(id -u)/; s/^APP_GID=.*/APP_GID=$(id -g)/" .env
sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" database/connection/db.env
```

**2. Start the database and make the tables:**
```bash
docker compose up -d --wait postgres
database/script/apply.sh
```

**3. Start the app.** The first time takes a few minutes:
```bash
docker compose up -d --build --wait
```

**4. Open http://localhost:1001 and make the first account.** It becomes the **admin**. After that, everyone who can open the page
can make their own account. To stop that, set `REGISTRATION=closed` in `.env` and run `docker compose up -d`.

To install it on a phone, the app needs an `https://` address. To run it on a server with automatic updates, see
[PROJECT.md](PROJECT.md).

**Every day**

| To do | Command |
| --- | --- |
| Start | `docker compose up -d` |
| Stop | `docker compose down` (never add `-v`: that deletes your data) |
| See what goes wrong | `docker compose logs -f app` |
| Get a new version | `git pull`, run new SQL files (see below), then `docker compose up -d --build` |

## For developers

| Read | For |
| --- | --- |
| [PROJECT.md](PROJECT.md) | The whole process: CI, CD, the server and every setting |
| [references.md](references.md) | What the app must do |
| [CLAUDE.md](CLAUDE.md) | Rules for working on the code |

Made with React (Vite), Node.js (Express) and PostgreSQL 17.

| Service | Open from this machine | Inside Docker |
|---|---|---|
| App (pages and API) | http://localhost:1001 | 4004 |
| The same, only for this machine | http://localhost:3003/api/health/ready | 4004 |
| PostgreSQL 17, only for this machine | localhost:8001 | 5432 |

```
apps/backend/  apps/frontend/   the app (one image: Dockerfile)
database/connection/            connection settings (db.env is private, db.env.example is the template)
database/script/                SQL files, run by hand
database/migration/             backups made in Settings (private)
ansible/  .github/              installation on the server, CI and CD
e2e/                            browser tests, and the script for the pictures in docs/images
```

### Database changes
The app never changes the database structure by itself. Add `database/script/NNN_name.sql` (and `NNN_name.rollback.sql`), then run `database/script/apply.sh NNN_name.sql`.
Also make the change in `create-tables.sql`; the steps are in [the deployment skill](.claude/skills/deployment/SKILL.md).

**Updating a copy from before December 2026:** pages and API are now one container. Once:
```bash
docker compose up -d --wait postgres
database/script/apply.sh                      # safe to run again; adds what is missing
docker compose up -d --build --remove-orphans # removes the old nginx and api containers
```

### Backup and restore
On this computer, Settings > Backup writes a file to `database/migration/`. Restoring is manual and **replaces** the current data:
```bash
set -a; source database/connection/db.env; set +a
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" < database/migration/backup_....sql
```
To move real data without dummy data, see [database/script/migration](database/script/migration/README.md).
For the server, see [PROJECT.md](PROJECT.md#8-commands-on-the-web-server).

### Tests
```bash
apps/backend/test.sh     # API, rules, receipts, backup (throwaway database)
e2e/run.sh               # every screen in a real browser (throwaway copy of the app)
ansible/test.sh          # the real installation, on a throwaway server in Docker
e2e/screenshots.sh       # no test: makes the pictures of this page again
```
