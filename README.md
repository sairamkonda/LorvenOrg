# Lorven Organisation website: lorvenorg.in

A one-page website for Lorven Organisation (Hanamkonda, Warangal). Plain HTML, CSS and JavaScript with one small PHP file for the form, so it runs on any Hostinger web hosting plan with no build step.

## What's in this folder

| File | What it is |
|---|---|
| `index.html` | The whole page: all text, sections and contact details |
| `assets/css/style.css` | Design: colours, fonts, layout |
| `assets/js/main.js` | Animations, staircase drawing, FAQ search, form sending |
| `assets/img/` | Logo, emblem and icons (replace `logo.png` with the HD logo when ready) |
| `assets/fonts/` | Sora, Plus Jakarta Sans and Instrument Serif (free fonts, SIL Open Font License) |
| `contact.php` | Receives the form and emails it to info@lorvenorg.in, with the CV attached |
| `storage/` | Private folder on the server: a backup of every form message (`applications.csv`) and uploaded CVs (`cv/`). The web can't open it. |
| `.htaccess` | Server settings: privacy rules, caching, 404 page |
| `404.html`, `robots.txt`, `sitemap.xml` | "Page not found" page and files for Google |

## Putting the site live on Hostinger

### 1. Upload the files

**Option A: Git (best, updates come straight from GitHub)**
1. hPanel → **Websites** → lorvenorg.in → **Advanced** → **Git**.
2. Repository: `git@github.com:sairamkonda/LorvenOrg.git`. Branch: `main` (or the branch that has the latest site). Leave the directory empty, so it installs into `public_html`.
3. If the repository is private, Hostinger shows an **SSH key**. Copy it, then on GitHub go to the repository → **Settings** → **Deploy keys** → **Add deploy key**, paste it and save.
4. `public_html` must be empty before the first deploy. Delete Hostinger's default files first.
5. Click **Deploy**. Later, click Deploy again after each update, or turn on auto-deployment.

**Option B: Upload by hand**
1. On GitHub, use **Code** → **Download ZIP**.
2. hPanel → **File Manager** → `public_html` → upload the ZIP → **Extract**. Make sure `index.html` sits directly inside `public_html`, not in a sub-folder.

### 2. Point the domain (DNS is at GoDaddy)

Don't change the nameservers: your email (info@lorvenorg.in) is with GoDaddy and would stop working.

1. In hPanel, find your website's **IP address**.
2. GoDaddy → **My Products** → lorvenorg.in → **DNS**:
   - **A** record, name `@` → Hostinger IP address (delete any other `@` A records)
   - **CNAME** record, name `www` → `lorvenorg.in`
   - Leave **MX** and **TXT** records alone (they are for email).
3. Wait a few hours (up to 48).

### 3. Turn on HTTPS

hPanel → **Security** → **SSL** → install the free certificate for lorvenorg.in. Then switch on **Force HTTPS**.

### 4. Make sure form emails reach your inbox

The form sends from `no-reply@lorvenorg.in` through Hostinger's mail servers. So that email providers trust these messages, add Hostinger to the domain's SPF record:

- GoDaddy DNS → find the **TXT** record that starts with `v=spf1` → add `include:_spf.mail.hostinger.com` before the `~all` (or `-all`) at the end.
- Example: `v=spf1 include:secureserver.net include:_spf.mail.hostinger.com ~all`
- Don't create a second `v=spf1` record. Edit the existing one.
- If test emails still land in spam, ask Hostinger support which SPF entry covers emails sent by PHP scripts on your plan.

Every message is also saved on the server in `storage/applications.csv` (with CVs in `storage/cv/`), so nothing is lost even if an email goes to spam. Download them from hPanel → File Manager.

After going live, send a test from the form and check info@lorvenorg.in, including the spam folder.

## Still needed from Lorven

- [ ] **HD logo** (PNG with transparent background, or SVG). Replace `assets/img/logo.png` and `assets/img/logo-mark.png`.
- [ ] **Founder photo** (Umakanth Bemulgi), and a few lines in his own words for the About section.
- [ ] **Real photos**: office, team, training sessions, RNR award events, rallies. These matter more than anything else for making the site feel real.
- [ ] **Facebook page link** (currently only Instagram is linked).
- [ ] **Check every detail** (address, phone numbers, founder's name and qualifications, career stages, hubs). This text came from a Google AI summary, which can contain mistakes.

Places waiting for content are marked on the page with a dashed orange outline (the `todo` class in `index.html`).
