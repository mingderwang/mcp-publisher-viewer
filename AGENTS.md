Security-First Development Guidelines

1. Mission

All development MUST follow security-first engineering principles.

Security is a design requirement, not an optional feature.

Primary objectives:

* Minimize attack surface.
* Prefer secure defaults.
* Avoid unnecessary dependencies.
* Use established cryptographic implementations.
* Prevent authentication bypass and account takeover.
* Protect sessions, credentials, and user data.
* Make security controls testable and auditable.

AI agents MUST NOT weaken security controls to make implementation easier.

2. Technology Stack

Preferred stack:

* Runtime: Bun
* Language: TypeScript (strict mode)
* Functional architecture: Effect
* Authentication: WebAuthn / FIDO2 Passkeys
* WebAuthn implementation: @simplewebauthn/server
* Browser integration: @simplewebauthn/browser
* Input validation: Zod
* Database: SQLite or PostgreSQL
* Session management: Server-side sessions
* Browser session transport: Secure HttpOnly Cookies

Do not introduce additional frameworks or dependencies without a clear technical justification.

3. Authentication Architecture

3.1 Passkey First

Use Passkeys as the primary authentication mechanism.

Do NOT introduce:

* Password-based authentication
* Password storage
* Password reset flows
* JWT authentication
* Custom cryptographic implementations

Use established WebAuthn implementations.

3.2 WebAuthn Requirements

All registration and authentication operations MUST:

* Generate cryptographically secure challenges.
* Use unique, unpredictable challenges.
* Bind challenges to the initiating user and operation.
* Store challenges server-side.
* Enforce short challenge expiration.
* Consume challenges exactly once.
* Verify challenge equality.
* Verify expected origin.
* Verify expected RP ID.
* Verify credential ownership.
* Verify user presence.
* Require user verification.
* Reject expired or previously consumed challenges.
* Reject malformed authentication responses.

Use an explicit algorithm allowlist.

Never trust browser-provided authentication status.

3.3 Registration Security

Passkey registration is a sensitive account operation.

Requirements:

* Never allow anonymous users to register credentials against an existing account.
* Require an authenticated session or a secure, independently verified account-enrollment process.
* Require fresh authentication for adding credentials to an existing account.
* Bind registration challenges to the intended account.
* Prevent credential ID duplication.
* Notify users when a new credential is registered.
* Provide credential listing and revocation.
* Record registration events in security audit logs.

Email ownership alone MUST NOT be considered sufficient authorization for adding a Passkey.

3.4 Credential Storage

Store only necessary credential metadata:

* Credential ID
* Public key
* User ID
* Credential transports
* Signature counter
* Backup eligibility
* Backup state
* Registration timestamp
* Last authentication timestamp
* Revocation status

Never store private keys.

Do not assume every synced Passkey has a monotonically increasing signature counter. Treat counter anomalies as risk signals rather than universal proof of compromise.

Do not require attestation unless the application has a documented device-trust requirement and a compatible authenticator policy.

4. Session Security

JWT MUST NOT be used for browser authentication.

Use opaque, cryptographically random server-side session identifiers.

Requirements:

* Minimum 256 bits of randomness.
* Store only a hash of the session identifier when practical.
* HttpOnly cookies.
* Secure cookies in production.
* SameSite=Lax or stricter where compatible.
* Explicit cookie Path and expiration.
* Session expiration and idle timeout.
* Session rotation after authentication.
* Session invalidation on logout.
* Session revocation after credential removal or account recovery when appropriate.
* Limit concurrent sessions according to application policy.

Never store authentication tokens in:

* localStorage
* sessionStorage
* URLs
* browser-visible JavaScript variables intended for persistence

CSRF Protection

SameSite cookies are not a complete CSRF defense.

For state-changing requests:

* Validate Origin where applicable.
* Use CSRF tokens or an equivalent robust protection mechanism.
* Reject unexpected content types.
* Never perform state changes through GET requests.

5. Account Recovery

Account recovery MUST NOT become an authentication bypass.

Requirements:

* Support multiple registered Passkeys.
* Allow users to revoke lost credentials.
* Require strong identity verification for recovery.
* Notify users of recovery operations.
* Record recovery events.
* Invalidate affected sessions.
* Apply additional restrictions after recovery.
* Protect recovery mechanisms against social engineering.

Email-only recovery MUST NOT automatically grant full account access.

High-value accounts SHOULD support hardware security keys as an additional credential option.

6. Passkey Device Trust

Understand the difference between:

Synced Passkeys

Examples:

* Apple iCloud Keychain
* Google Password Manager
* Other supported credential synchronization providers

Advantages:

* Convenient cross-device access.
* Easier recovery.
* Better usability.

Considerations:

* Security depends partly on the provider account and its recovery mechanisms.
* Compromise of a trusted endpoint can expose authentication capabilities.

Device-bound Passkeys

Examples:

* Hardware security keys
* Compatible platform authenticators

Advantages:

* Credentials are not synchronized through ordinary cloud credential synchronization.
* Can provide stronger control over credential custody.

Considerations:

* Hardware loss requires backup credentials.
* Device-bound status must not be inferred merely from a browser response.
* Attestation and authenticator policies require careful design.

Do not claim that all Passkeys are hardware-bound or equally resistant to endpoint compromise.

7. Application Security

Input Validation

* Validate all untrusted input.
* Use Zod schemas at application boundaries.
* Reject unexpected fields where appropriate.
* Apply size and length limits.
* Normalize input only when the data format requires it.
* Never rely on frontend validation alone.

XSS Protection

* Avoid unsafe HTML rendering.
* Avoid eval and dynamic code execution.
* Sanitize untrusted HTML when HTML rendering is necessary.
* Use Content Security Policy.
* Consider Trusted Types where supported.
* Never expose secrets in frontend bundles.

HTTP Security

Use appropriate HTTP security headers.

* Content-Security-Policy
* Strict-Transport-Security
* X-Content-Type-Options
* Referrer-Policy
* Appropriate frame restrictions

Use HTTPS in production.

API Security

* Apply rate limiting.
* Limit request body sizes.
* Validate authentication and authorization independently.
* Apply least-privilege access.
* Avoid exposing internal errors.
* Prevent IDOR vulnerabilities.
* Protect sensitive operations with fresh authentication.
* Use parameterized database queries.

Database Security

* Use parameterized queries.
* Restrict database permissions.
* Protect database backups.
* Avoid storing unnecessary personal information.
* Never store Passkey private keys.
* Protect session records.
* Apply appropriate retention policies.

8. Effect Architecture

Use Effect for application-level security orchestration.

Recommended services:

* AuthService
* PasskeyService
* CredentialService
* SessionService
* PermissionService
* ChallengeStore
* SecurityAuditService

Responsibilities:

AuthService:

* Authentication workflows
* Registration workflows
* Login and logout

PasskeyService:

* WebAuthn challenge generation
* Registration verification
* Authentication verification

CredentialService:

* Credential persistence
* Credential revocation
* Credential management

SessionService:

* Session creation
* Session rotation
* Session expiration
* Session revocation

PermissionService:

* Authorization
* Role-based access control
* Resource-level permissions

SecurityAuditService:

* Authentication events
* Credential registration
* Credential revocation
* Recovery operations
* Suspicious activity

Use typed errors instead of silently swallowing exceptions.

Use dependency injection through Effect Context and Layer.

Do not place cryptographic verification logic in React components or frontend code.

9. Dependency Security

Before adding a dependency:

1. Check whether an existing dependency already provides the functionality.
2. Review package ownership and maintenance activity.
3. Check published security advisories.
4. Review transitive dependencies.
5. Check package provenance where available.
6. Investigate suspicious install scripts.
7. Pin and lock dependency versions.

Recommended security tools:

* OSV-Scanner
* Socket Security
* Semgrep
* Gitleaks
* npm audit

Use automated dependency scanning in CI.

Do not automatically install packages merely because an AI agent suggests them.

Do not blindly upgrade dependencies without checking compatibility and security advisories.

10. AI Agent Security Rules

AI agents MUST:

* Inspect existing project architecture before modifying files.
* Preserve existing security boundaries.
* Explain security-sensitive changes.
* Use established cryptographic libraries.
* Avoid implementing custom cryptography.
* Never hardcode secrets.
* Never expose secrets in logs.
* Never disable security checks to make tests pass.
* Never weaken authentication requirements without explicit authorization.
* Never introduce insecure fallback authentication.
* Review dependency changes.
* Add security tests for authentication changes.

AI agents MUST NOT:

* Remove authentication checks without authorization.
* Automatically trust client-provided roles.
* Accept unsigned JWTs.
* Disable TLS verification.
* Disable CSRF protection as a workaround.
* Commit API keys or credentials.
* Bypass WebAuthn challenge verification.
* Allow credential enrollment without proper authorization.

11. Security Testing

Every security-sensitive feature MUST include tests.

Required test categories:

WebAuthn

* Valid registration.
* Invalid registration.
* Invalid challenge.
* Replayed challenge.
* Expired challenge.
* Wrong origin.
* Wrong RP ID.
* Invalid signature.
* Duplicate credential.
* Unauthorized credential enrollment.

Sessions

* Valid session.
* Expired session.
* Revoked session.
* Session rotation.
* Logout invalidation.
* CSRF rejection.
* Session fixation prevention.

Application Security

* Invalid input.
* Oversized requests.
* XSS payloads.
* Authorization bypass.
* IDOR attempts.
* Rate-limit enforcement.

Dependencies

* Known vulnerability scanning.
* Malicious package detection.
* Secret scanning.
* Static analysis.

Security tests MUST run in CI before production deployment.

12. Security Audit and Monitoring

Record security-relevant events:

* Successful authentication.
* Failed authentication.
* Passkey registration.
* Passkey revocation.
* Session creation.
* Session revocation.
* Account recovery.
* Suspicious authentication activity.

Logs MUST NOT contain:

* Private keys.
* Full authentication responses.
* Session identifiers.
* Access tokens.
* Secrets.
* Unnecessary personal data.

Use structured logging and appropriate retention policies.

13. Development Workflow

Before implementation:

1. Inspect the existing architecture.
2. Identify authentication boundaries.
3. Identify sensitive data.
4. Review dependencies.
5. Document security assumptions.

During implementation:

1. Follow least privilege.
2. Validate all untrusted input.
3. Use Effect services.
4. Keep security-sensitive logic server-side.
5. Add tests.

Before committing:

1. Run TypeScript checks.
2. Run unit tests.
3. Run security tests.
4. Run dependency vulnerability scans.
5. Run secret scanning.
6. Review the final diff.

Before production:

1. Verify HTTPS.
2. Verify RP ID and origin configuration.
3. Verify secure cookie settings.
4. Verify challenge storage and expiration.
5. Verify recovery procedures.
6. Verify database backups.
7. Verify credential revocation.
8. Verify monitoring and incident response.

14. Security Decision Policy

When multiple implementations are available, prefer:

1. Established and maintained implementations.
2. Smaller attack surface.
3. Secure defaults.
4. Explicit security guarantees.
5. Minimal dependencies.
6. Clear and testable behavior.
7. Compatibility with Bun and TypeScript.

Do not assume that a newer package is automatically more secure.

Do not assume that zero dependencies means zero vulnerabilities.

Do not claim a system is secure solely because it uses Passkeys.

15. Definition of Done

A security-sensitive implementation is not complete until:

* Authentication requirements are implemented.
* Authorization requirements are implemented.
* Input validation is present.
* Security tests pass.
* Dependency scans have been reviewed.
* No secrets are exposed.
* Session revocation works.
* Credential revocation works.
* Security-sensitive events are auditable.
* Remaining risks are documented.

Final principle:

Security must be enforced by the application architecture and server-side verification, not by AI agent instructions or frontend behavior alone.

When uncertain, choose the safer implementation and explain the trade-offs before proceeding.
