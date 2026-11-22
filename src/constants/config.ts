/**
 * Core configuration constants for Antigravity Remote mobile wrapper.
 *
 * Top-level WebView navigation uses explicit HTTPS application/account hosts.
 */

export const ANTIGRAVITY_DASHBOARD_URL = 'https://antigravity.google.com';

export const GOOGLE_ACCOUNTS_URL = 'https://accounts.google.com';

export const WEBSITE_URL = 'https://frictionventures.com/antigravity-remote';

export const PRIVACY_POLICY_URL =
  'https://frictionventures.com/antigravity-remote/privacy-policy';

export const TERMS_OF_SERVICE_URL =
  'https://frictionventures.com/antigravity-remote/terms-of-service';

export const SOURCE_REPO_URL =
  'https://github.com/marcus-friction/antigravity-remote';

export const REMOTE_CONTROL_DOCS_URL =
  'https://antigravity.google/docs/remote-control';

export const CUSTOM_APP_SCHEME = 'antigravity-remote:';

/**
 * Exact application and account hosts permitted as top-level documents.
 * permitted to load inside the authenticated application WebView. Any external
 * HTTPS link outside these hosts will be handed off safely to the OS browser.
 */
export const ALLOWED_IN_APP_HOSTS: ReadonlySet<string> = new Set([
  'antigravity.google.com',
  'antigravity.google',
  'accounts.google.com',
  'myaccount.google.com',
  'accounts.youtube.com',
  'gds.google.com',
  'consent.google.com',
]);

/**
 * Hostnames that indicate the user is actively on a Google authentication
 * or account challenge screen (login, 2FA, Passkey, Workspace SSO).
 */
export const GOOGLE_AUTH_HOSTS: ReadonlySet<string> = new Set([
  'accounts.google.com',
  'myaccount.google.com',
  'accounts.youtube.com',
  'gds.google.com',
  'consent.google.com',
]);

/**
 * Origins whose cookies should be backed up to and restored from the
 * hardware-backed Keychain / Keystore vault.
 */
export const COOKIE_SYNC_URLS: readonly string[] = [
  'https://antigravity.google.com',
  'https://accounts.google.com',
];

/**
 * iOS SecureStore backup keys and conservative per-item chunking limits.
 */
export const SECURE_STORE_META_KEY = 'agy_cookie_vault_meta_v2';
export const SECURE_STORE_CHUNK_PREFIX = 'agy_cookie_vault_chunk_v2_';
export const SECURE_STORE_SNAPSHOT_PREFIX = 'agy_cookie_vault_snapshot_v3_';
export const SECURE_STORE_SIGN_OUT_KEY = 'agy_session_cleanup_pending';
export const LEGACY_SECURE_STORE_META_KEY_V1 = 'agy_cookie_vault_meta_v1';
export const LEGACY_SECURE_STORE_CHUNK_PREFIX_V1 = 'agy_cookie_vault_chunk_v1_';
export const SECURE_STORE_MIGRATION_V2_KEY = 'agy_cookie_migration_v2_done';
export const SECURE_STORE_LAST_URL_KEY = 'agy_last_active_url_v1';
export const SECURE_STORE_KEEP_ALIVE_MINUTES_KEY = 'agy_keep_alive_minutes_v1';
export const SECURE_STORE_ACTION_NOTIFICATIONS_KEY =
  'agy_action_notifications_v1';
export const SECURE_STORE_DRAWER_GUIDANCE_SEEN_KEY =
  'agy_drawer_guidance_seen_v1';
export const SECURE_STORE_INTRO_TOUR_SEEN_KEY = 'agy_intro_tour_seen_v1';
export const KEEP_ALIVE_DURATION_OPTIONS = [0, 5, 15, 30, 60] as const;
export const DEFAULT_KEEP_ALIVE_MINUTES = 0;
export const IOS_KEEP_ALIVE_ENABLED_MINUTES = 30;
export const ACTION_NOTIFICATION_MODES = [
  'off',
  'approvals',
  'all_attention',
] as const;
export const DEFAULT_ACTION_NOTIFICATION_MODE = 'off';
export const ACTION_INBOX_DEEP_LINK = 'antigravity-remote://inbox';
export const SECURE_STORE_CHUNK_SIZE = 1800;
export const MAX_COOKIE_CHUNKS = 32;

/**
 * Platform-matched mobile browser User-Agent strings.
 *
 * Why this is required:
 * Default Android WebView includes `; wv` and default iOS WKWebView omits the
 * `Version/... Mobile/... Safari/...` token, which triggers Google OAuth's
 * `403: disallowed_useragent` block on `accounts.google.com`. Using standard
 * mobile browser User-Agents allows first-party `.google.com` login and 2FA
 * flows to use browser-compatible identifiers. Google may still reject embedded
 * authentication; this is not a guarantee of sign-in or passkey support.
 */
export const IOS_SAFARI_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1';

export const ANDROID_CHROME_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
