# VPS Deployment Guide

This guide will help you set up your VPS at `72.62.163.53` for deployment.

## 1. Prerequisites (Run on your VPS)
SSH into your server:
```bash
ssh root@72.62.163.53
```

Run these commands on the server to install Node.js (v18+), Git, and PM2:

```bash
# Update system
apt update && apt upgrade -y

# Install Git
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
apt install git -y

# Install Node.js (via NVM)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
source ~/.bashrc
nvm install 18
nvm use 18
nvm alias default 18

# Install PM2
npm install -g pm2
```

## 2. Setup Project
Clone your repository and set up environment variables.

```bash
## 2. Setup Project (Private Repository)
Since your repository is private, you need to authorize your VPS to access it using a "Deploy Key".

1.  **Generate a Key on VPS:**
    Run this **ON YOUR VPS**:
    ```bash
    ssh-keygen -t ed25519 -C "vps-deploy-key" -f ~/.ssh/id_ed25519 -N ""
    cat ~/.ssh/id_ed25519.pub
    ```
    *Copy the output (starts with `ssh-ed25519 ...`).*

2.  **Add Key to GitHub:**
    - Go to your Repository on GitHub.
    - Settings -> **Deploy Keys** -> **Add deploy key**.
    - Title: `VPS`
    - Key: (Paste the key you just copied)
    - **Do NOT** check "Allow write access" (unless you need it), read-only is safer.
    - Click **Add key**.

3.  **Clone & Run:**
    Now, back **ON YOUR VPS**, run:
    ```bash
    # 1. Add GitHub to known hosts (Avoids "Are you sure?" prompt)
    mkdir -p ~/.ssh
    ssh-keyscan -t ed25519 github.com >> ~/.ssh/known_hosts

    # 2. Go home & Clone
    cd ~
    git clone git@github.com:DHIMANvivek/webutilspro-backend.git

    # Enter directory
    cd webutilspro-backend

    # Setup Env
    cp .env.example .env
    nano .env
    # PASTE your production variables. Save (Ctrl+X, Y, Enter).

    # Install & Start
    npm install --production
    pm2 start ecosystem.config.js --env production
    pm2 save
    pm2 startup
    ```
```

## 3. Configure GitHub Actions (Auto-Deploy)
For the "Auto-Deploy" feature to work, GitHub needs access to your VPS.

1.  **Generate SSH Key Pair (On your Local Machine, NOT VPS):**
    ```bash
    ssh-keygen -t rsa -b 4096 -C "github-actions" -f ./vps_key
    # Press Enter for no passphrase
    ```

2.  **Add Public Key to VPS:**
    - Copy the content of `vps_key.pub`.
    - On VPS (`ssh root@72.62.163.53`):
      ```bash
      mkdir -p ~/.ssh
      nano ~/.ssh/authorized_keys
      # Paste the public key content on a new line. Save and exit.
      chmod 700 ~/.ssh
      chmod 600 ~/.ssh/authorized_keys
      ```

3.  **Add Secrets to GitHub:**
    - Go to your Repository Settings -> Secrets and variables -> Actions.
    - Add the following secrets:
        - `VPS_HOST`: `72.62.163.53`
        - `VPS_USERNAME`: `root`
        - `VPS_SSH_KEY`: (Copy the content of the PRIVATE `vps_key` file you generated locally)

## 4. Done!
Now, whenever you push changes to the `main` branch, GitHub Actions will automatically:
1.  SSH into your VPS.
2.  Pull the latest code.
3.  Install dependencies.
4.  Restart the application.
