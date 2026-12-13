# Jeu de valeurs valide, modifiable par chaque test.
valid_env() {
  cat <<'ENV'
REGISTRY=ghcr.io/auroraagencebj
TAG=v1.0.0
API_DOMAIN=api.covoiturage.bj
ADMIN_DOMAIN=admin.covoiturage.bj
WEB_DOMAIN=app.covoiturage.bj
POSTGRES_USER=covoiturage
POSTGRES_PASSWORD=0123456789abcdef0123456789abcdef
POSTGRES_DB=covoiturage
LEGAL_TEXTS_VALIDATED=true
ALLOW_DRAFT_LEGAL_TEXTS=false
PUBLIC_BASE_URL=https://api.covoiturage.bj
CORS_ORIGINS=https://admin.covoiturage.bj
JWT_ACCESS_SECRET=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
JWT_REFRESH_SECRET=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
SMS_PROVIDER=http
SMS_API_URL=https://sms.example.com/send
SMS_API_KEY=cle
PUSH_PROVIDER=expo
MAPS_PROVIDER=google
GOOGLE_MAPS_API_KEY=gkey
PAYMENT_PROVIDER=fedapay
FEDAPAY_ENV=live
FEDAPAY_SECRET_KEY=sk_live_reelle
FEDAPAY_WEBHOOK_SECRET=wh_live_reel
S3_ENDPOINT=https://s3.example.com
S3_BUCKET=covoiturage-documents
S3_ACCESS_KEY=AKIAREELLE
S3_SECRET_KEY=secretreel
ENV
}

# Configuration d'un serveur de DÉMONSTRATION valide (DEMO_MODE=true, tout en sandbox ou simulé).
demo_env() {
  valid_env | sed -E \
    -e '/^(PAYMENT_PROVIDER|FEDAPAY_ENV|FEDAPAY_SECRET_KEY|MAPS_PROVIDER|GOOGLE_MAPS_API_KEY|PUSH_PROVIDER|LEGAL_TEXTS_VALIDATED|S3_ENDPOINT|SMS_PROVIDER|SMS_API_URL|SMS_API_KEY)=/d'
  cat <<'ENV'
DEMO_MODE=true
DEMO_OTP_CODE=123456
S3_DOMAIN=fichiers.demo.covoiturage.bj
S3_ENDPOINT=https://fichiers.demo.covoiturage.bj
LEGAL_TEXTS_VALIDATED=false
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=ACaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
TWILIO_AUTH_TOKEN=jeton-de-test
TWILIO_FROM=+15005550006
PAYMENT_PROVIDER=fedapay
FEDAPAY_ENV=sandbox
FEDAPAY_SECRET_KEY=sk_sandbox_test
MAPS_PROVIDER=stub
PUSH_PROVIDER=console
ENV
}
