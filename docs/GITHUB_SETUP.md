# Push this project to GitHub (from VS Code)

## 0. One-time setup

1. Install Git: https://git-scm.com/downloads, then check in a terminal: `git --version`
2. Create a free GitHub account: https://github.com
3. Tell Git who you are (use the same email as your GitHub account):

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

## 1. Open the project in VS Code

1. Unzip `parkshare.zip`.
2. VS Code: **File > Open Folder** and select the folder that **directly contains** `package.json`, `server/` and `client/`. If unzipping created `parkshare/parkshare`, open the inner one.
3. Open the terminal: **Ctrl + `** (backtick). Check you are in the right place:

```bash
ls        # you should see: README.md  server  client  docker-compose.yml ...
```

## 2. Create the empty repository on GitHub

1. GitHub > **+** (top right) > **New repository**.
2. Name: `parkshare`. Choose Private or Public.
3. **Do not** tick "Add a README", ".gitignore" or "license" (the project already has them).
4. Click **Create repository** and copy the URL, for example `https://github.com/<username>/parkshare.git`.

## 3. Push the code

Run these in the VS Code terminal:

```bash
git init
git branch -M main
git add .
git status
```

**Check the output of `git status`.** `server/.env` must NOT be listed (it is ignored on purpose). `server/.env.example` should be listed. Then:

```bash
git commit -m "chore: initial project setup"
git remote add origin https://github.com/<username>/parkshare.git
git push -u origin main
```

When asked to sign in, a browser window opens: approve it. If it asks for a password, use a **Personal Access Token** (GitHub > Settings > Developer settings > Personal access tokens), not your account password. Alternatively install the GitHub CLI and run `gh auth login`.

Refresh the repository page. Your code and README are now on GitHub.

## 3b. Same thing using the VS Code buttons

1. Left sidebar > **Source Control** icon > **Initialize Repository**.
2. Check the file list (no `.env`), type a message such as `chore: initial project setup`, click **Commit**.
3. Click **Publish Branch** and choose your GitHub account and Private/Public.

## 4. Create the `dev` branch

```bash
git checkout -b dev
git push -u origin dev
```

## 5. Protect `main` and add teammates

1. Repo > **Settings > Collaborators > Add people**: add the other 3 teammates.
2. **Settings > Branches > Add branch protection rule** for `main`:
   - Require a pull request before merging (1 approval)
   - Require status checks to pass (select the CI jobs after the first run)

## 6. Teammates: get the code and start working

```bash
git clone https://github.com/<username>/parkshare.git
cd parkshare
git checkout dev
cp server/.env.example server/.env
docker compose up --build
git checkout -b feat/<your-feature>
```

Daily routine:

```bash
git checkout dev && git pull            # get latest
git checkout feat/<your-feature>
git merge dev                           # keep your branch up to date
git add . && git commit -m "feat: ..."
git push -u origin feat/<your-feature>  # then open a Pull Request into dev
```

## Common problems

| Problem | Fix |
|---|---|
| `remote origin already exists` | `git remote set-url origin <url>` |
| `failed to push some refs` (remote has files) | The repo was created with a README. Run `git pull origin main --allow-unrelated-histories`, resolve conflicts, then push |
| `.env` shows up in `git status` | Make sure `.gitignore` is in the repo root. If it was already committed: `git rm --cached server/.env`, commit, and **change all secrets** |
| `Authentication failed` | Use a Personal Access Token or `gh auth login` |
| `src refspec main does not match any` | You have not committed yet: run `git add .` and `git commit` first |
| Wrong folder pushed (extra `parkshare/` level) | Delete the `.git` folder, open the inner folder in VS Code and repeat step 3 |
