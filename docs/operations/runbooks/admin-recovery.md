# Admin recovery

Use this when a platform admin is locked out. `--reset` keeps the account, sets a temporary
password and sets `mustChangePassword`. It prints `password reset for <ID>` and never prints the
password. The temporary password must pass the password policy and must not contain the SteamX ID.

## Staging

Set `ADMIN_STEAMX_ID` and a temporary `ADMIN_PASSWORD` in `apps/backend/.env`, then run:

```powershell
pnpm infra:create-admin --staging --reset
```

This runs `admin-create` as a one-off ECS task. Never point the local command at staging.

## Local

Keep the password out of files and shell history:

```powershell
$env:ADMIN_STEAMX_ID = Read-Host "Admin SteamX ID"
$securePassword = Read-Host "Temporary password" -AsSecureString
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
try {
  pnpm --filter @steamx/backend admin:create --reset
} finally {
  Remove-Item Env:ADMIN_STEAMX_ID, Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
  Remove-Variable securePassword -ErrorAction SilentlyContinue
}
```
