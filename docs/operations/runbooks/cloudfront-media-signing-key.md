# CloudFront media signing key

CDK deploys the public key (`mediaSigningPublicKeyPem` in the environment config). The private key
lives only in the Secrets Manager secret named by `mediaSigningPrivateKeySecretName`. The App stack
injects it into the API as `CLOUDFRONT_PRIVATE_KEY`. CDK does not create the secret.
`infra:destroy-data` deletes it.

## Setup

```powershell
openssl genrsa -out private_key.pem 2048
openssl rsa -pubout -in private_key.pem -out public_key.pem
aws secretsmanager create-secret --name <secret-name> --region <region> --secret-string "file://private_key.pem"
```

Use `put-secret-value` if the secret already exists. Paste `public_key.pem` into
`mediaSigningPublicKeyPem`. Deploy Foundation and App, check that a video plays on the deployed site,
then delete the local private key. Never commit it.

## Rotation

Generate a new pair, update both the public PEM and the secret value, and deploy Foundation, then
App. CloudFront public keys are immutable, so CDK creates a new key with a new key-pair id. The App
deploy passes the new id to the task (`CLOUDFRONT_KEY_PAIR_ID`) and starts new tasks, which read the
new secret. There is only one
active key, so existing video cookies stop working as the change propagates. Viewers have to
request access again.

## Symptoms

- If the API fails at startup with a `CLOUDFRONT_PRIVATE_KEY` validation error, the secret is not a
  valid PEM.
- If video returns 403 from CloudFront while images and PDFs work, the public key and the secret
  do not match. Run the smoke test.
