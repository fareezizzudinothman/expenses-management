# How this project works, from code to server

This file explains the whole process: working on the app, CI, CD, the server, and every setting.
What the app must do is in [references.md](references.md). Short commands are in [README.md](README.md).

This repository is public. Never write passwords, keys, server addresses or the real address of the app here.

## 1. Overview

```
your computer -> branch -> pull request -> CI -> you merge -> CI on main -> CD
   CD job 1: build the image -> GHCR (image storage of GitHub)
   CD job 2: Tailscale -> Ansible server -> playbook -> web server -> test of the public address

visitor -> Cloudflare Tunnel -> nginx-proxy:80 -> expenses-management-app:4004 -> postgres-db
```

| Part | What it is |
| --- | --- |
| App | One container: Node.js 22 (Express) sends the React pages and the API, port 4004 |
| Database | PostgreSQL 17. On the server it is shared by all apps: database `pdb`, schema `expenses_management` |
| Files | Receipt photos are in the database. Only backups are files, in the folder `storage/` |

## 2. Folders

| Folder or file | What is in it |
| --- | --- |
| `apps/backend`, `apps/frontend` | The code of the app |
| `Dockerfile`, `.dockerignore` | How the image is built, and what may go into it |
| `docker-compose.yml` | Only for your computer: app and its own PostgreSQL |
| `database/script` | SQL files and the scripts that run them |
| `.github/workflows` | `ci.yml` (checks) and `cd.yml` (installs) |
| `ansible/playbooks` | What Ansible does on the web server |
| `ansible/test.sh`, `e2e/run.sh`, `apps/backend/test.sh` | The tests |

## 3. Working on a change

1. Start from the newest `main`: `git fetch && git switch -c feature/<name> --no-track origin/main`
2. Make the change. First start on a new computer: see [README.md](README.md).
3. Run the tests. They use throwaway containers, never your own data:
   ```bash
   npm run lint --prefix apps/backend && npm run lint --prefix apps/frontend
   npm test --prefix apps/frontend
   apps/backend/test.sh     # API, rules and tables
   e2e/run.sh               # every screen in a real browser
   ansible/test.sh          # the real installation on a throwaway server (needs Ansible)
   ```
4. Push the branch and open a pull request to `main`.
5. Is there a new SQL file? Run it on the web server **before** merging (part 8).
6. When CI is green: merge. **A merge updates the live app by itself**, also when only a text file changed.

## 4. CI: is the code good?

File: `.github/workflows/ci.yml`. Runs for every pull request to `main`, and again after the merge. About 7 minutes.
It has no passwords and never touches a server.

| Job | What it does |
| --- | --- |
| Check source code | No private files in Git, code style, theme colours, build of the pages, shell scripts, playbook syntax, known vulnerabilities |
| Test the running app | Builds the image, tests the API as a database user with few rights, compares `create-tables.sql` with the numbered SQL files, clicks through every screen, and runs the real playbook on a throwaway server |

## 5. CD: install the new version

File: `.github/workflows/cd.yml`. Starts by itself when CI on `main` was successful. GitHub only starts it from the
default branch, so that must be `main`. One deployment runs at a time.

**Job 1, publish:** builds exactly the tested commit and stores it as
`ghcr.io/fareezizzudinothman/expenses-management`, with the names `sha-<commit>` and `latest`.

**Job 2, deploy:** only if the variable `DEPLOY_ENABLED` is `true`.

1. Checks that all secrets are set.
2. Joins the Tailscale network for a few minutes, with the tag `tag:ci`.
3. Prepares SSH. The key of the server is checked strictly.
4. Downloads `ansible/` and `database/script/` to `/opt/expenses-management-deploy` on the Ansible server.
5. Installs the Ansible Galaxy packages and checks the syntax.
6. Runs the playbook with the inventory of `/opt/ansible-homelab`.
7. Opens `<APP_URL>/api/health/ready`. It must say that everything works.
8. Removes the SSH key, also after a failure.

The logs on GitHub are public, so the output of Ansible is only in `~/expenses-management-deploy.log` on the
Ansible server.

## 6. What the playbook does on the web server

1. Checks the connection, `postgres-db`, `nginx-proxy` and the networks `proxy_network` and `database_network`.
2. Makes the folders, and updates the SQL files and scripts.
3. Makes these files **only if they do not exist**, and never changes them later:
   `db.env` (with random passwords), `compose.yaml` (later only the line `image` changes) and the Nginx file.
4. Downloads the image, starts the container and waits until it is healthy.
5. For a new Nginx file: tests it, then reloads Nginx. If the test fails, the file is removed again, so other apps keep working.
6. Checks that the app is ready. It never creates or changes tables.

```
/opt/webstack/
  infrastructure/nginx/conf.d/expenses-management.conf
  projects/expenses-management/
    deployment/
      compose.yaml
      database/connection/db.env       private
      database/scripts/
      nginx/                           empty
    storage/                           files of Settings > Backup
```

Because of point 3, a later change in `ansible/playbooks/files/compose.yaml`, `db.env.j2` or `nginx.conf.j2` does
**not** reach the server by itself. Make the same change there by hand.

## 7. Settings

### GitHub
Settings > Secrets and variables > Actions. GitHub never shows a saved secret again, so keep them in a password manager.

| Secret | What it is |
| --- | --- |
| `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET` | Tailscale OAuth client, scope `auth_keys`, tag `tag:ci` |
| `ANSIBLE_HOST` | Tailscale address of the Ansible server |
| `ANSIBLE_SSH_PRIVATE_KEY` | Private SSH key for the Ansible server, with the BEGIN and END lines |
| `ANSIBLE_KNOWN_HOSTS` | Output of `ssh-keyscan -t ed25519 <ANSIBLE_HOST>` |
| `ANSIBLE_VAULT_PASSWORD` | Opens `vault.yml` of the homelab |
| `APP_URL` | Address of the app, such as `https://expenses.example.com`. With `https://`, no `/` and no space at the end |

| Variable | What it is |
| --- | --- |
| `DEPLOY_ENABLED` | `true` = CD installs on the server. Anything else = CD only stores the image |
| `HOMELAB_PATH` | Optional. Folder with `inventory.ini`; without it `/opt/ansible-homelab` |

Also needed:
- Settings > General: the default branch is `main`.
- The package in GHCR: public, or `sudo docker login ghcr.io` once on the web server. In Package settings > Manage
  Actions access, this repository needs the role Write.

### Servers and Cloudflare
- Ansible server: `sudo install -d -o ubuntu -g ubuntu /opt/expenses-management-deploy`, and `ssh` to the web server
  works without a question.
- Cloudflare Tunnel: a public hostname for the app, to `http://nginx-proxy:80`.
- Cloudflare, SSL/TLS > Edge Certificates: **Always Use HTTPS** on. Otherwise passwords can be sent without encryption.

### The app on the server: `database/connection/db.env`
Made by the first deployment. After a change: `sudo docker compose up -d` in the folder `deployment`.

| Setting | What it is |
| --- | --- |
| `POSTGRES_HOST`, `_PORT`, `_DB`, `_SCHEMA`, `_USER`, `_PASSWORD` | Connection to the database. The password is random |
| `JWT_SECRET` | Signs the logins. If it changes, everyone must log in again |
| `REGISTRATION` | `after_admin` = everyone can register, after the admin was made. `closed` = nobody. `open` = everyone, and the first one becomes the admin; not for a public server |
| `REGISTER_LIMIT` | Optional. New accounts per hour from one address, normally 10 |
| `AUTH_LIMIT` | Optional. Login tries per minute from one address, normally 10 |
| `TRUST_PROXY_HOPS` | `1`, because Nginx is in front. With a wrong number, the limits count the wrong visitor |
| `APP_TZ` | Time zone, normally `Asia/Kuala_Lumpur` |
| `ANTHROPIC_API_KEY` | Optional, for the AI receipt reader. The scans of **all** users are then paid with this key |

On your computer the same settings are in `.env` and `database/connection/db.env`; copy them from the `.example` files.

## 8. Commands on the web server

Always first: `cd /opt/webstack/projects/expenses-management/deployment`. The scripts show what they will do and ask for
the name of the database: `pdb`.

**First installation.** The first deployment stops with "not ready", because there are no tables yet. Then, once:
```bash
sudo bash database/scripts/create-database.sh
sudo bash database/scripts/apply-sql.sh --new
sudo docker exec -it expenses-management-app node src/cli/create-admin.js
```
After that, choose "Re-run failed jobs" in the CD run, and save `db.env` in a password manager.

**A new SQL file**, after its branch was pushed and **before** merging:
```bash
sudo curl -fsSL -o database/scripts/NNN_name.sql https://raw.githubusercontent.com/fareezizzudinothman/expenses-management/BRANCH/database/script/NNN_name.sql
sudo bash database/scripts/apply-sql.sh database/scripts/NNN_name.sql
```
How to write one: [.claude/skills/deployment/SKILL.md](.claude/skills/deployment/SKILL.md).

**Restore a backup.** This replaces all current data:
```bash
sudo docker compose stop
sudo bash database/scripts/apply-sql.sh ../storage/backup_....sql
sudo bash database/scripts/apply-sql.sh database/scripts/grant-rights.sql
sudo docker compose start
```
Backups are made only with the button in Settings > Backup, and are on the same disk as the server. Download them.

**Look at the app:**
```bash
sudo docker ps --filter name=expenses-management-app
sudo docker logs --tail 50 expenses-management-app
```

**Go back to an older version**, on the **Ansible server**:
```bash
cd /opt/expenses-management-deploy/ansible/playbooks
ANSIBLE_CONFIG=/opt/ansible-homelab/ansible.cfg ansible-playbook -i /opt/ansible-homelab/inventory.ini --ask-vault-pass \
  playbook-expenses-management-deploy.yaml -e app_version=sha-OLDER_COMMIT
```
The next merge installs the newest version again.

## 9. Is it working?

| Address | Meaning |
| --- | --- |
| `/api/health/live` | The program runs. Docker uses it |
| `/api/health/ready` | The tables, all SQL files and the backup folder are in order. CD uses it |

If "ready" gives 503, the reason is only in the log of the container.

## 10. Problems we already had

| What you see | Reason and solution |
| --- | --- |
| CD does not start after a merge | The default branch is not `main`, or CI on `main` was not green |
| `error from registry: denied` while storing the image | The repository may not write to the package yet. Package settings > Manage Actions access > role Write, then "Re-run all jobs" |
| "The deployment failed" after a few seconds, and the folder on the web server does not exist | One of the first checks failed. Look in the log on the Ansible server. With us, `APP_URL` was most likely wrong |
| "The app is not ready" at the first deployment | Expected: make the tables (part 8) |
| "The app is not ready" later | An SQL file was probably not run. See the log of the container |
| `No such file or directory` on the web server | The playbook did not run yet. First solve the error in CD |
| The address gives 404 | The tunnel works, but Nginx does not know the app: the playbook did not finish, or `APP_URL` has another name |
| `REMOTE HOST IDENTIFICATION HAS CHANGED` on the Ansible server | First compare the fingerprint on the console of the web server, then `ssh-keygen -R <address>` |
| `db.env` was deleted | The next deployment makes a new one. Run `create-database.sh` again for the new password. Everyone must log in again |
