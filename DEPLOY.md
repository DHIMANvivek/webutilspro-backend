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

## 7. Start Floci for Cloud Lab

Install Docker on the VPS if it is not already installed:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-plugin
sudo usermod -aG docker ubuntu
newgrp docker
```

Start the Floci AWS emulator. It binds to `127.0.0.1`, so it is reachable by the backend on the VPS but not exposed publicly.

```bash
cd ~/webutilspro-backend
docker compose -f docker-compose.floci.yml up -d
docker compose -f docker-compose.floci.yml ps
curl http://127.0.0.1:4566/_floci/health
```

Add these values to the backend `.env`:

```bash
FLOCI_ENDPOINT_URL=http://127.0.0.1:4566
FLOCI_DEFAULT_REGION=us-east-1
```

Restart the backend:

```bash
pm2 restart webutilspro-api
```

Check the Cloud Lab API:

```bash
curl http://127.0.0.1:4000/api/floci/status
```
