# CloudFront media signing key

CDK deploys the public PEM configured per environment. Store its matching private PEM only in that
environment's Secrets Manager secret. INFRA-12 does not grant ECS access to the secret.

## Setup

Generate an RSA-2048 pair:

```powershell
openssl genrsa -out private_key.pem 2048
openssl rsa -pubout -in private_key.pem -out public_key.pem
```

Set `mediaSigningPublicKeyPem` to the contents of `public_key.pem`. Create the secret using the
configured `mediaSigningPrivateKeySecretName`:

```powershell
aws secretsmanager create-secret --name <secret-name> --region <region> --secret-string "file://private_key.pem"
```

If it already exists, use `put-secret-value` instead. Never commit the private PEM. Deploy
Foundation and run `pnpm --dir infra staging:media:smoke`; then securely remove the local private
key.

## Rotation

Update the public PEM and secret value with the same new pair. CloudFront public keys are immutable;
CDK creates a new key and updates the trusted key group. Deploy Foundation and rerun the smoke test.
There is one active key, so existing cookies stop working as the change propagates.
