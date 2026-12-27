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
    src/           from api/
    config.php     written on the server, never uploaded from your computer
    uploads/       pasted pictures, made by the site. Never delete or overwrite.
```

Uploads are automatic (below). The database, `config.php` and the server settings are set up by hand, once.

## Automatic deploy

`.github/workflows/deploy.yml` tests every pull request to `main`. A push to `main` runs the tests, builds, and copies the result into `DOCROOT` with `rsync --delete`: **files in `DOCROOT` that are not in the repository are removed.** These are left alone, wherever noted:

- `api/config.php` and `api/uploads/`
- `.well-known/`, `cgi-bin/`, `error_log`, `.htaccess.ea4bak`, `.user.ini` and `php.ini` (in any folder)

Nothing is deployed unless `DOCROOT/api/config.php` exists on the server, so a wrong path cannot wipe another site. Once it exists, **every push to `main` deploys for real.** No database changes are ever run.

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

1. Do steps 1 to 4 below, and check `web/public/.htaccess` for handler lines (step 5).
2. Merge into `main`. The tests run, then the deploy stops with "api/config.php is not on the server". That is expected.
3. Write `config.php` on the server (step 8; create the `api` folder first).
4. In GitHub, open **Actions > Deploy to Bluehost > Run workflow** on `main`, leaving **Dry run** ticked. Nothing is changed.
5. Open the run's **Sync files** step and read the list. Lines starting `*deleting` are files that a real run removes. If any of them should stay, do not go on.
6. Run the workflow again with **Dry run** unticked, then do steps 9 to 11.

Do not push to `main` between steps 3 and 5: it would deploy without the dry run.

Steps 6 and 7, and "Uploading a new version by hand", are only needed if you upload without GitHub.

## Before the first upload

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

In cPanel's **File Manager**, turn on **Settings > Show Hidden Files**. If `DOCROOT/.htaccess` exists, look for lines cPanel added, such as a block starting `# php -- BEGIN cPanel-generated handler`. Copy those lines into `web/public/.htaccess` on your computer, so that each upload keeps them. The automatic deploy overwrites `DOCROOT/.htaccess` every time, so commit that change. MultiPHP INI Editor can add lines there too.

## Build and upload

### 6. Build

```powershell
npm --prefix web ci
npm --prefix web run build
```

### 7. Upload

Using File Manager or SFTP:

1. The **contents** of `web/dist/` (including the hidden `.htaccess`) into `DOCROOT/`.
2. From `api/`: `index.php`, the hidden `.htaccess` and the whole `src/` folder into `DOCROOT/api/`.

Do **not** upload your local `api/config.php` or `api/uploads/`. `vendor/`, `tests/` and `node_modules/` are not needed on the server.

### 8. Write `config.php` on the server

Create `DOCROOT/api/config.php` in File Manager, with your own values:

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
    'session_path' => '/home/CPANELUSER/wishlist_sessions',
    'uploads_dir' => '',
];
```

`session_path` must be an absolute path outside `public_html` and outside `DOCROOT`. The site creates the folder.

## Check the server

### 9. Settings check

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

### 10. Check the site

In PowerShell:

```powershell
curl.exe -sI https://wishlist.terrorskull.com/l/abc
curl.exe -sI https://wishlist.terrorskull.com/api/health
curl.exe -sI http://wishlist.terrorskull.com/api/health
curl.exe -sI https://wishlist.terrorskull.com/api/config.php
curl.exe -sI https://wishlist.terrorskull.com/api/src/auth.php
curl.exe -s https://wishlist.terrorskull.com/api/health
```

Expected, in order:

1. `200`, with `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow` and `X-Content-Type-Options: nosniff`.
2. `200`, the same three, `Content-Type: application/json` and `Cache-Control: no-store`.
3. `301` to the `https` address.
4. `403`. If it is anything else, stop and fix this before going on.
5. `403`.
6. `{"ok":true,"owners":1}`.

If every page redirects to itself in a loop, HTTPS ends at a proxy and PHP and Apache see plain HTTP. That needs a change to both `.htaccess` files.

### 11. First use

1. Log in at `https://wishlist.terrorskull.com/admin`.
2. In **People**, rename **Me** to your name. Recipients see it as "whose wish" on your gifts.
3. **Test pasting a picture now.** Add a gift, copy any picture and paste it into the paste box, save, and check that the picture shows. If it fails, try a small picture. The host's firewall (ModSecurity) may block large request bodies: look in cPanel's error log or ask Bluehost to allow it for `/api/admin/picture/upload`.
4. Try **Get picture** with a Steam store link.
5. Do one full purchase: make a test person, gift and list, **Copy link**, open it in a private window, mark it bought and undo it. Then archive the test list.

## Uploading a new version by hand

1. If cPanel changed `DOCROOT/.htaccess`, copy its handler lines into `web/public/.htaccess` first (step 5).
2. Build (step 6) and upload (step 7) again, replacing files.
3. **Never overwrite or delete `DOCROOT/api/config.php` or `DOCROOT/api/uploads/`.** Do not delete `DOCROOT/api/` or `DOCROOT/` to "start clean". Keep `.well-known/`, `.user.ini` and `php.ini` too.
4. Old files in `DOCROOT/assets/` may be deleted once the new version works.

Changes to `db/schema.sql` are never applied by an upload. Do not import it again over a database in use.

## Backups

Back up these together, from time to time and before a new version:

- The database: **phpMyAdmin > Export**.
- `DOCROOT/api/uploads/`: the only copy of pasted pictures.
- `DOCROOT/api/config.php`, kept somewhere private.
