# Backend Auto Deploy

This backend is configured to deploy to the Oracle VPS at `141.148.206.42` whenever code is pushed to the `main` branch.

## 1. Connect to the VPS

```bash
ssh -i "/Users/vivekdhiman/Desktop/very imp/ssh-key-2026-05-25.key" ubuntu@141.148.206.42
```

## 2. Prepare the VPS

Run these commands on the VPS:

```bash
sudo apt update
sudo apt install -y git curl
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
```

## 3. Give the VPS GitHub Repo Access

Run this on the VPS:

```bash
ssh-keygen -t ed25519 -C "oracle-vps-deploy" -f ~/.ssh/id_ed25519 -N ""
cat ~/.ssh/id_ed25519.pub
```

Copy the public key, then add it in GitHub:

- Repository settings
- Deploy keys
- Add deploy key
- Do not enable write access

Then clone and start the backend:

```bash
cd ~
ssh-keyscan -t ed25519 github.com >> ~/.ssh/known_hosts
git clone git@github.com:DHIMANvivek/webutilspro-backend.git
cd webutilspro-backend
npm install --production
nano .env
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup
```

## 4. Give GitHub Actions VPS Access

Run this on your local machine:

```bash
ssh-keygen -t ed25519 -C "github-actions-oracle" -f ./oracle_actions_key -N ""
cat oracle_actions_key.pub
```

Copy the public key output. On the VPS, add it to `authorized_keys`:

```bash
mkdir -p ~/.ssh
nano ~/.ssh/authorized_keys
chmod 700 ~/.ssh
chmod 600 ~/.ssh/authorized_keys
```

## 5. Add GitHub Actions Secrets

In GitHub, open repository settings:

- Secrets and variables
- Actions
- New repository secret

Add:

```text
VPS_HOST=141.148.206.42
VPS_USERNAME=ubuntu
VPS_SSH_KEY=<contents of local oracle_actions_key private file>
```

## 6. Deploy

Push to `main`. GitHub Actions will SSH into the VPS and run:

```bash
cd ~/webutilspro-backend
git pull origin main
npm install --production
pm2 restart ecosystem.config.js --env production
pm2 save
```

Check the app on the VPS:

```bash
pm2 status
pm2 logs webutilspro-api
```

## 7. HTTPS for the IP address

The API has no domain. Its address is `https://141.148.206.42`, and the website uses it in `next.config.js` and `lib/backend.ts`.

Let's Encrypt gives certificates to IP addresses too, but only for 6 days at a time, and certbot needs version 5.4 or newer. Ubuntu's own package is too old, so certbot comes from snap, which also renews the certificate by itself:

```bash
sudo snap install --classic certbot
sudo /snap/bin/certbot certonly --webroot -w /var/www/html \
  --preferred-profile shortlived --ip-address 141.148.206.42 \
  --cert-name 141.148.206.42 --deploy-hook "systemctl reload nginx"
```

The nginx site is `/etc/nginx/sites-available/webutilspro.com`. Two things in it matter:

- The server on port 443 is the `default_server`, because browsers send no server name to an IP address.
- Port 80 stays open and serves `/.well-known/acme-challenge/` from `/var/www/html`. Without it, the certificate can't be renewed.

Check the renewal with `sudo /snap/bin/certbot renew --dry-run`.

A cron job of the user `ubuntu` calls `/api/health` every 10 minutes and writes failures to `~/api-ping.log`. See it with `crontab -l`.
