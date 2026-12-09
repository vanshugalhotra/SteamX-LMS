# CloudFront media signing key

The public key is configured in the environment's `mediaSigningPublicKeyPem` value and deployed
as a CloudFront public key in its trusted key group. Store only the matching private key in
Secrets Manager; CDK and ECS do not create or read this secret in INFRA-12.

## Initial setup

Generate an RSA-2048 key pair on a trusted workstation:

```sh
openssl genrsa -out private_key.pem 2048
openssl rsa -pubout -in private_key.pem -out public_key.pem
```

For a new environment, copy `public_key.pem` into that environment's `mediaSigningPublicKeyPem`
config. Staging already has its public PEM configured; use its matching private-key file rather
than generating a different key. The secret name is the environment's
`mediaSigningPrivateKeySecretName` value. Create the secret with the private PEM as its value (do
not pass the value as a command-line string):

```text
aws secretsmanager create-secret --name steamx-staging-cloudfront-media-signing-private-key --region ap-south-1 --secret-string file://private_key.pem
```

If the secret already exists, use `aws secretsmanager put-secret-value --secret-id <secret-name>
--region <region> --secret-string file://private_key.pem`. Remove the local private-key file after
the secret is stored. Never commit either private-key file or secret value. Deploy Foundation, then
run `pnpm --dir infra staging:media:smoke`.

## Rotation

Generate a new key pair, replace the environment's public PEM, and update the existing secret value
with `put-secret-value`. CloudFront public keys are immutable: the CDK construct derives the
CloudFormation resource identity from the public PEM, so changing it creates a new public-key
resource and updates the trusted key group instead of attempting an in-place key update. Deploy
Foundation, then verify with the smoke command. This configuration has one active public key, so
existing signed cookies stop working as CloudFront propagates the replacement; plan rotation around
that short interruption.

`staging:destroy` leaves Foundation and this secret in place. The staging data-destroy scripts remove
the separately managed secret after the Foundation stack is deleted.
