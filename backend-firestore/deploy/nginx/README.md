# Nginx Security Hardening Package (NOT Applied Live)

These files prepare the approved Nginx hardening for `sadhya-vm` (`/etc/nginx/sites-available/sadhya`). Keep `/etc/nginx/conf.d/sadhya-api-upstream.conf` (`127.0.0.1:8080`, backup `127.0.0.1:8081`) unchanged.

## 1. Back Up Existing Config
```bash
sudo cp -a /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak.$(date +%Y%m%d)
sudo cp -a /etc/nginx/sites-available/sadhya /etc/nginx/sites-available/sadhya.bak.$(date +%Y%m%d)
```

## 2. Install Security Headers Snippet
```bash
sudo cp /var/www/sadhya/backend-firestore/deploy/nginx/sadhya-security-headers.conf \
  /etc/nginx/snippets/sadhya-security-headers.conf
```

## 3. Add Inside `http { ... }` in `/etc/nginx/nginx.conf`
```nginx
server_tokens off;
limit_req_zone $binary_remote_addr zone=sadhya_api_limit:10m rate=20r/s;
```

## 4. Update `443 ssl` `server { ... }` in `/etc/nginx/sites-available/sadhya`
```nginx
include snippets/sadhya-security-headers.conf;

# Block hidden files (preserve ACME challenge for Certbot)
location ~ /\.(?!well-known) {
    deny all;
    return 404;
}

# Inside existing `location /api/`:
#   limit_req zone=sadhya_api_limit burst=40 nodelay;
#   limit_req_status 429;
# Keep `proxy_buffering off;`, SSE timeouts, and `/voice` WebSocket upgrade intact.
# Do NOT filter or rewrite OPTIONS or PATCH requests (required for CORS preflight & PATCH /api/automations/:id).

# Remove `json` from the 1-year immutable asset regex:
location ~* \.(?:js|css|woff2?|ttf|eot|svg|png|jpe?g|webp|gif|ico|mp3|wav|mp4|webm|avif)$ {
    include snippets/sadhya-security-headers.conf;
    expires 1y;
    add_header Cache-Control "public, max-age=31536000, immutable";
}

# Serve JSON with short revalidation instead of 1y immutable:
location ~* \.json$ {
    include snippets/sadhya-security-headers.conf;
    add_header Cache-Control "public, max-age=300, must-revalidate";
}
```

## 5. Validate, Reload & Verify
```bash
sudo nginx -t && sudo systemctl reload nginx

# Hide Nginx version + confirm security headers
curl -sI https://sadhya.app/ | grep -iE 'server:|strict-transport|x-content-type|x-frame|referrer-policy|permissions-policy|content-security'

# Confirm dotfiles are blocked
curl -s -o /dev/null -w "%{http_code}\n" https://sadhya.app/.env        # expect 404
curl -s -o /dev/null -w "%{http_code}\n" https://sadhya.app/.git/config # expect 404

# Confirm JSON is not cached 1y immutable
curl -sI https://sadhya.app/manifest.json | grep -i cache-control

# Confirm CORS preflight permits PATCH
curl -si -X OPTIONS https://sadhya.app/api/automations/test \
  -H "Origin: https://sadhya.app" \
  -H "Access-Control-Request-Method: PATCH" | grep -iE 'http/|access-control-allow-methods'
```

## 6. Rollback
```bash
sudo cp -a /etc/nginx/nginx.conf.bak.$(date +%Y%m%d) /etc/nginx/nginx.conf
sudo cp -a /etc/nginx/sites-available/sadhya.bak.$(date +%Y%m%d) /etc/nginx/sites-available/sadhya
sudo nginx -t && sudo systemctl reload nginx
```
