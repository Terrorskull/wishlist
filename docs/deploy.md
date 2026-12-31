# Deploying to Bluehost

The live site is `https://wishlist.terrorskull.com`: the built front end in the subdomain's document root, with `api/` inside it. `DOCROOT` below means that folder, and `CPANELUSER` means your cPanel user name.

```
DOCROOT/
  .htaccess        from web/dist/
  index.html       from web/dist/
  assets/          from web/dist/
  api/
    .htaccess      from api/
    index.php      from api/
    preview.php    from api/, sends list pages with their title for link previews
    src/           from api/
    config.php     written on the server, never uploaded from your computer
    uploads/       pasted pictures, made by the site. Never delete or overwrite.
```

Uploads are automatic (below). The database, `config.php` and the server settings are set up by hand, once.

## Automatic deploy

`.github/workflows/deploy.yml` tests every pull request to `main`, except one that changes only the version and changelog files, as a release does. A push to `main` runs the tests, builds, and copies the result into `DOCROOT` with `rsync --delete`: **files in `DOCROOT` that are not in the repository are removed.** These are left alone, wherever noted:

- `api/config.php` and `api/uploads/`
- `.well-known/`, `cgi-bin/`, `error_log`, `.htaccess.ea4bak`, `.user.ini` and `php.ini` (in any folder)

Nothing is deployed unless `DOCROOT/api/config.php` exists on the server and mentions `admin_password_hash`, and `DEPLOY_PATH` must be a folder inside your home directory other than `public_html`. This catches most wrong paths, not all: a folder that holds another copy of this site would still be overwritten. Once it exists, **every push to `main` deploys for real.** No database changes are ever run.

### SSH key and secrets

1. Make a key used only for deploys. In PowerShell, pressing Enter twice for an empty passphrase:

   ```powershell
   ssh-keygen -t ed25519 -f "$HOME\.ssh\wishlist_deploy" -C wishlist-deploy
   ```

2. In cPanel, open **SSH Access > Manage SSH Keys > Import Key**, paste the contents of `wishlist_deploy.pub` as the public key, then **Manage > Authorize** it.
3. Check the login, which should print the folder:

   ```powershell
   ssh -i "$HOME\.ssh\wishlist_deploy" -p 22 CPANELUSER@SERVER 'cd DOCROOT && pwd'
   ```

4. In the GitHub repository, open **Settings > Secrets and variables > Actions** and add:

   | Secret | Value |
   |---|---|
   | `SSH_PRIVATE_KEY` | The whole of `wishlist_deploy` (the file without `.pub`), including the BEGIN and END lines |
   | `SSH_HOST` | The server name |
   | `SSH_USER` | `CPANELUSER` |
   | `SSH_PORT` | The SSH port, usually `22` |
   | `DEPLOY_PATH` | The full path of `DOCROOT`, as `pwd` printed it. Letters, digits, `.`, `-`, `_` and `/` only |

### First deploy

1. Create the subdomain (step 1 below), then the [SSH key and GitHub secrets](#ssh-key-and-secrets) above (the login check needs the folder to exist). Then do steps 2 to 5 (PHP, database, password hash, handler lines).
2. Merge into `main`. The tests run, then the deploy stops with "Nothing was deployed: DEPLOY_PATH/api/config.php on the server is missing". That is expected. Do not use **Re-run jobs** on this failed run, then or later: it is a push run, so once `config.php` exists it deploys for real. Use **Run workflow** (step 4).
3. Write `config.php` on the server (step 6).
4. In GitHub, open **Actions > Deploy to Bluehost > Run workflow** on `main`, leaving **Dry run** ticked. Nothing is changed.
5. Open the run's **Sync files** step and read the list. Lines starting `*deleting` are files that a real run removes. If any of them should stay, do not go on.
6. Run the workflow again with **Dry run** unticked, then do steps 7 to 9.

Do not push to `main` between steps 3 and 5: it would deploy without the dry run.

This is the normal way to upload. [Uploading by hand](#fallback-uploading-by-hand) is only for when GitHub cannot be used.

## Server setup

### 1. Subdomain and SSL

1. In cPanel, open **Domains** and create `wishlist.terrorskull.com` if it is not there. Note its document root.
2. Open **SSL/TLS Status** and check that the subdomain has a certificate (run **AutoSSL** if not). The site sends every visitor to HTTPS, so it needs one.

If the document root is inside the main site's `public_html`, check two things:

- **The main site's automatic deploy.** If it copies into `public_html` with `rsync --delete` (or anything else that removes unknown files), it will delete the wishlist, including `config.php` and the pasted pictures. Exclude the wishlist folder there first, or move the subdomain's document root outside `public_html`.
- **The main site's `.htaccess`.** Some of its settings also apply to subfolders. The wishlist is also reachable as `terrorskull.com/<folder>`, where it will not work properly.

### 2. PHP version

In **MultiPHP Manager**, set `wishlist.terrorskull.com` to **PHP 8.5**. Do this before building, as cPanel may write lines into `DOCROOT/.htaccess` (see step 5).

### 3. Database

1. In **MySQL Databases**, create a database and a user with a long random password. cPanel puts your account name in front of both.
2. Add the user to the database with only **SELECT, INSERT, UPDATE, DELETE**.
3. In **phpMyAdmin**, select the new database, open **Import** and import `db/schema.sql`. Import it once only.

### 4. Admin password hash

On your computer, in PowerShell, in the project folder (Docker running):

```powershell
docker compose up -d --wait web
docker compose exec web php -r "echo password_hash(readline('Password: '), PASSWORD_BCRYPT), PHP_EOL;"
```

Type a long password that you use nowhere else (it shows as you type) and copy the line that starts with `$2y$`. Do not use the development password.

### 5. PHP handler lines

In cPanel's **File Manager**, turn on **Settings > Show Hidden Files**. If `DOCROOT/.htaccess` exists, look for lines cPanel added, such as a block starting `# php -- BEGIN cPanel-generated handler`. Copy those lines into `web/public/.htaccess` on your computer, so that each upload keeps them. The automatic deploy overwrites `DOCROOT/.htaccess` every time, so commit that change and get it into `main`; a copy that is only on your computer is not deployed. MultiPHP INI Editor can add lines there too, so after any change made in it, repeat this copy step.

### 6. Write `config.php` on the server

In File Manager, create the `DOCROOT/api` folder if it is not there, then create `DOCROOT/api/config.php` with your own values:

```php
<?php

return [
    'db_host' => 'localhost',
    'db_name' => 'CPANELUSER_wishlist',
    'db_user' => 'CPANELUSER_wishlist',
    'db_pass' => 'THE DATABASE PASSWORD',
    // In single quotes: the hash contains $ signs.
    'admin_password_hash' => 'THE LINE FROM STEP 4',
    'cookie_secure' => true,
    // Outside every document root, so other sites on the account cannot serve it.
    'session_path' => '/home3/CPANELUSER/wishlist_sessions',
    'uploads_dir' => '',
];
```

Then select `config.php` in File Manager, open **Permissions** and set it to `600`, so that only your account can read it.

After changing the admin password (`admin_password_hash`), empty the `session_path` folder to end existing sessions.

Leave `uploads_dir` empty. A folder of your own inside `DOCROOT` (other than `api/uploads`) would be deleted by the automatic deploy, pictures and all.

`session_path` must be an absolute path outside `public_html` and outside `DOCROOT`. The site creates the folder.

**Use your account's real home path, or logging in will fail.** It is often not `/home/...` (on this host it starts with `/home3`). Copy it from the top of File Manager, or print it over SSH (the single quotes matter):

```powershell
ssh -i "$HOME\.ssh\wishlist_deploy" -p 22 CPANELUSER@SERVER 'echo $HOME'
```

## Check the server

**Before opening any page, watch for a redirect loop.** If opening the site ends in "too many redirects", HTTPS ends at a proxy and Apache sees plain HTTP. In **both** `web/public/.htaccess` and `api/.htaccess`, add this line directly under `RewriteCond %{HTTPS} !=on`:

```apache
RewriteCond %{HTTP:X-Forwarded-Proto} !=https
```

Commit the change and deploy it, so that the next upload does not undo it. If the loop remains, the proxy does not send that header: ask Bluehost how it marks HTTPS requests.

### 7. Settings check

Create `DOCROOT/check-k3v9.php` (pick your own random name) with:

```php
<?php
header('Content-Type: text/plain');
echo 'PHP: ', PHP_VERSION, "\n";
foreach (['curl', 'dom', 'gd', 'mbstring', 'pdo_mysql'] as $name) {
    echo "$name: ", extension_loaded($name) ? 'yes' : 'MISSING', "\n";
}
$gd = function_exists('gd_info') ? gd_info() : [];
foreach (['JPEG Support', 'PNG Support', 'WebP Support'] as $name) {
    echo "gd $name: ", empty($gd[$name]) ? 'MISSING' : 'yes', "\n";
}
echo 'display_errors: ', filter_var(ini_get('display_errors'), FILTER_VALIDATE_BOOL) ? 'ON (turn it off)' : 'off', "\n";
echo 'post_max_size: ', ini_get('post_max_size'), "\n";
ini_set('memory_limit', '384M');
echo 'memory_limit after raising: ', ini_get('memory_limit'), "\n";
echo 'REMOTE_ADDR: ', $_SERVER['REMOTE_ADDR'], "\n";
echo 'X-Forwarded-For: ', $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '(none)', "\n";
```

Open `https://wishlist.terrorskull.com/check-k3v9.php` and check:

| Line | Needed | If not |
|---|---|---|
| PHP | 8.5.x | Step 2 |
| Every extension and GD format | `yes` | Turn it on in cPanel (**Select PHP Version** or **MultiPHP**), or ask Bluehost |
| `display_errors` | `off` | See below |
| `post_max_size` | `8M` or more | Raise it in **MultiPHP INI Editor** |
| `memory_limit after raising` | `384M` | Set `memory_limit` to `384M` in **MultiPHP INI Editor** |
| `REMOTE_ADDR` | Your own public address (search "what is my IP" on the same connection) | See below |

**`display_errors`.** It must be off, or a PHP warning can appear inside a reply. Turn it off in **MultiPHP INI Editor** for the subdomain, or create `DOCROOT/.user.ini` containing the line `display_errors=Off`. PHP rereads that file only every few minutes, so wait five and reload the check until it says `off`.

**`REMOTE_ADDR`.** The login locks for 15 minutes after 5 wrong passwords from one address. If `REMOTE_ADDR` is not your own address (for example the same value from your phone on mobile data and from your computer), there is a proxy in front of the site and everyone shares that lock: a stranger guessing passwords would lock you out too. Do not trust `X-Forwarded-For` by hand; the code would need a change that knows the proxy.

**Delete the check file when you are done.**

### 8. Check the site

In PowerShell:

```powershell
curl.exe -s -D - -o NUL https://wishlist.terrorskull.com/l/abc
curl.exe -s -D - -o NUL https://wishlist.terrorskull.com/api/health
curl.exe -s -D - -o NUL http://wishlist.terrorskull.com/api/health
curl.exe -s -D - -o NUL https://wishlist.terrorskull.com/api/config.php
curl.exe -s -D - -o NUL https://wishlist.terrorskull.com/api/src/auth.php
curl.exe -s https://wishlist.terrorskull.com/api/health
```

The first five print the reply's status and headers. Do not use `curl -I` here: it sends a HEAD request, which the API answers with 404 even when all is well.

Expected, in order:

1. `200`, with `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow` and `X-Content-Type-Options: nosniff`.
2. `200`, the same three, `Content-Type: application/json` and `Cache-Control: no-store`.
3. `301` to the `https` address.
4. `403`. If it is anything else, stop and fix this before going on.
5. `403`.
6. `{"ok":true,"owners":1}`.

If `/api/health` fails right after you write `config.php`, check its permissions (step 6): PHP must be able to read it, which `600` allows when PHP runs as your account.

If something fails (for example a `500`, or `Server error` in a reply), read `DOCROOT/api/error_log` and **Errors** in cPanel.

### 9. First use

1. Log in at `https://wishlist.terrorskull.com/admin`.
2. In **People**, rename **Me** to your name. Recipients see it as "whose wish" on your gifts when a list has wishes from more than one person.
3. **Test pasting a picture now.** Add a gift, copy any picture and paste it into the paste box, save, and check that the picture shows. If it fails, try a small picture. The host's firewall (ModSecurity) may block large request bodies: look in cPanel's error log or ask Bluehost to allow it for `/api/admin/picture/upload`.
4. Try **Get picture** with a Steam store link.
5. Do one full purchase. Add a test person and a list for them, add a test gift to it, **Copy link**, open it in a private window, mark the gift bought and undo it. Then **Remove** the test gift and **Archive** the list, and use **Delete forever** on the gift, the list and then the person.

## Fallback: uploading by hand

Only if the automatic deploy cannot be used. The server setup above is still needed.

1. If cPanel changed `DOCROOT/.htaccess`, copy its handler lines into `web/public/.htaccess` first and commit them (step 5).
2. Build:

   ```powershell
   npm --prefix web ci
   npm --prefix web run build
   ```

3. File Manager uploads files, not folders. Create `assets/`, `api/` and `api/src/` in `DOCROOT` first (if they are not there) and upload the files into each. Or use SFTP, which copies whole folders.
4. Upload, replacing files:
   - The **contents** of `web/dist/` (including the hidden `.htaccess`) into `DOCROOT/`.
   - From `api/`: `index.php` and the hidden `.htaccess` into `DOCROOT/api/` (with `preview.php`), and the files in `src/` into `DOCROOT/api/src/`.
5. **Never upload your local `api/config.php` or `api/uploads/`, and never overwrite or delete the ones on the server.** Do not delete `DOCROOT/api/` or `DOCROOT/` to "start clean". Keep `.well-known/`, `.user.ini` and `php.ini` too. `vendor/`, `tests/` and `node_modules/` are not needed on the server.
6. Old files in `DOCROOT/assets/` may be deleted once the new version works.

Changes to `db/schema.sql` are never applied by an upload, automatic or by hand. Do not import it again over a database in use.

## Updating an existing database

Deploys never change the database. If `db/schema.sql` was imported before gifts had a second store link, run this **before** that code is deployed, or gifts and lists stop loading:

```sql
ALTER TABLE gifts ADD COLUMN second_url VARCHAR(2000) NULL AFTER url;
```

If it was imported before lists had occasion dates, run this **before** that code is deployed, or saving a list fails:

```sql
ALTER TABLE lists ADD COLUMN occasion_date DATE NULL AFTER is_public;
```

If `db/schema.sql` was imported before gift priority existed, run this in **phpMyAdmin** (select the database, then **SQL**) before the code with priority is deployed:

```sql
ALTER TABLE gifts ADD COLUMN priority TINYINT NOT NULL DEFAULT 3 AFTER quantity;
```

If it was imported before list themes existed, run this **before** that code is deployed, or lists stop loading:

```sql
ALTER TABLE lists ADD COLUMN theme VARCHAR(20) NOT NULL DEFAULT 'lights' AFTER title;
```

If it was imported before the front page existed, run this **before** that code is deployed:

```sql
ALTER TABLE lists ADD COLUMN is_public TINYINT(1) NOT NULL DEFAULT 0 AFTER theme;
```

For gift tags, run this **before** that code is deployed, or gifts and lists stop loading:

```sql
CREATE TABLE tags (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(30) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE gift_tags (
    gift_id INT UNSIGNED NOT NULL,
    tag_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (gift_id, tag_id),
    FOREIGN KEY (gift_id) REFERENCES gifts (id),
    FOREIGN KEY (tag_id) REFERENCES tags (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

## Copying existing store pictures

The site keeps its own copy of a gift's picture when the gift is saved. For gifts saved before it did, run this once over SSH, after the code is deployed:

```
/opt/cpanel/ea-php85/root/usr/bin/php DOCROOT/api/pictures.php
```

It prints how many it copied, and names the gifts whose pictures it could not fetch. Those keep their old address. Running it again is safe and retries them.

## Backups

`api/backup.php` saves the database and the pasted pictures into a dated folder, such as `wishlist-20270101-040000` (the time is UTC), and keeps the newest 14. It runs from the command line only, and refuses a folder inside `public_html` or `DOCROOT`.

**A backup records what has been bought, your own gifts included.** Do not open `database.sql` if you want to stay surprised.

### Daily cron job

Set this up once, after the code is deployed. In cPanel, open **Cron Jobs**, choose **Once Per Day**, and enter this command with your own paths (one line):

```
/opt/cpanel/ea-php85/root/usr/bin/php DOCROOT/api/backup.php /home3/CPANELUSER/wishlist_backups
```

`DOCROOT` is the full path, as for `DEPLOY_PATH`. The job prints nothing when it works, so a **Cron Email** from it means it failed. Set that address at the top of the Cron Jobs page.

**Check the first run.** Cron does not say when a job succeeds, so look in File Manager for `wishlist_backups` the next day (or set the job a few minutes ahead, then change it back). It should hold a dated folder with `database.sql` and `uploads`. If there is none and the email says the PHP program was not found, ask Bluehost for the path to the PHP 8.5 command line program.

### Copies elsewhere

The backups are on the same server as the site, so download one now and then: in File Manager, select a dated folder, **Compress**, then **Download**. Also keep a copy of `DOCROOT/api/config.php` somewhere private, as it is not in the backups.

### Restoring

1. In **phpMyAdmin**, select the database, open **Import** and import `database.sql`. This replaces everything in it with what the backup holds.
2. Copy the files in the backup's `uploads` folder into `DOCROOT/api/uploads/`.
