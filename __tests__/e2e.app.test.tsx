jest.mock('../src/services/webData', () => ({
  clearWebData: jest.fn(async () => undefined),
  configureNativeKeepAlive: jest.fn(async () => undefined),
  syncNativeActionNotification: jest.fn(async () => undefined),
  clearNativeActionNotification: jest.fn(async () => undefined),
  requestNativeNotificationPermission: jest.fn(async () => true),
  installNativeDocumentStartScript: jest.fn(async () => undefined),
}));
import React from 'react';
import renderer, { act, ReactTestRenderer } from 'react-test-renderer';

const mockSecureStoreData = new Map<string, string>();
const mockCookieStore = new Map<string, Record<string, any>>();
const mockAppStateListeners = new Set<(state: string) => void>();
const mockKeyboardShowListeners = new Set<(event: any) => void>();
const mockKeyboardHideListeners = new Set<() => void>();
const mockLinkingListeners = new Set<(event: { url: string }) => void>();
const mockBackPressListeners = new Set<() => boolean>();
let mockInitialUrl: string | null = null;
let mockNextTimingInterrupted = false;
let mockWindowDimensions = { width: 390, height: 844 };
const mockOpenURL = jest.fn(async (_url: string) => true);
const mockOpenSettings = jest.fn(async () => undefined);
const mockPermissionsCheck = jest.fn(async (_permission: string) => false);
const mockPermissionsRequest = jest.fn(
  async (_permission: string) => 'granted',
);

jest.mock('react-native', () => {
  const ReactLib = require('react');
  const mockComponent = (name: string) =>
    ReactLib.forwardRef((props: any, ref: any) =>
      ReactLib.createElement(name, { ...props, ref }, props.children),
    );

  class MockAnimatedValue {
    _value: number;
    constructor(initialValue: number) {
      this._value = initialValue;
    }
    setValue(nextValue: number) {
      this._value = nextValue;
    }
    stopAnimation(cb?: (value: number) => void) {
      cb?.(this._value);
    }
    interpolate() {
      return 1;
    }
  }

  return {
    Platform: { OS: 'ios', Version: 34 },
    PermissionsAndroid: {
      check: (permission: string) => mockPermissionsCheck(permission),
      request: (permission: string) => mockPermissionsRequest(permission),
      RESULTS: { GRANTED: 'granted', DENIED: 'denied' },
    },
    StyleSheet: {
      create: (styles: any) => styles,
      hairlineWidth: 1,
      absoluteFillObject: {},
    },
    useWindowDimensions: () => mockWindowDimensions,
    Animated: {
      Value: MockAnimatedValue,
      View: mockComponent('Animated.View'),
      timing: (val: any, config: any) => ({
        start: (cb?: (result: { finished: boolean }) => void) => {
          if (mockNextTimingInterrupted) {
            mockNextTimingInterrupted = false;
            cb?.({ finished: false });
            return;
          }
          if (val && typeof val.setValue === 'function' && typeof config?.toValue === 'number') {
            val.setValue(config.toValue);
          }
          cb?.({ finished: true });
        },
      }),
      spring: (val: any, config: any) => ({
        start: (cb?: (result: { finished: boolean }) => void) => {
          if (val && typeof val.setValue === 'function' && typeof config?.toValue === 'number') {
            val.setValue(config.toValue);
          }
          cb?.({ finished: true });
        },
      }),
    },
    PanResponder: {
      create: (handlers: any) => ({ panHandlers: handlers }),
    },
    View: mockComponent('View'),
    ScrollView: mockComponent('ScrollView'),
    Text: mockComponent('Text'),
    TextInput: mockComponent('TextInput'),
    TouchableOpacity: mockComponent('TouchableOpacity'),
    Pressable: mockComponent('Pressable'),
    Modal: ({ visible, children, ...rest }: any) =>
      visible
        ? ReactLib.createElement('Modal', { visible, ...rest }, children)
        : null,
    KeyboardAvoidingView: mockComponent('KeyboardAvoidingView'),
    ActivityIndicator: mockComponent('ActivityIndicator'),
    AppState: {
      addEventListener: jest.fn(
        (_event: string, handler: (s: string) => void) => {
          mockAppStateListeners.add(handler);
          return {
            remove: () => mockAppStateListeners.delete(handler),
          };
        },
      ),
    },
    Keyboard: {
      addListener: jest.fn((event: string, handler: any) => {
        if (event === 'keyboardWillShow' || event === 'keyboardDidShow') {
          mockKeyboardShowListeners.add(handler);
          return { remove: () => mockKeyboardShowListeners.delete(handler) };
        }
        mockKeyboardHideListeners.add(handler);
        return { remove: () => mockKeyboardHideListeners.delete(handler) };
      }),
    },
    BackHandler: {
      addEventListener: jest.fn((_event: string, handler: () => boolean) => {
        mockBackPressListeners.add(handler);
        return { remove: () => mockBackPressListeners.delete(handler) };
      }),
    },
  };
});

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  return {
    SafeAreaProvider: ({ children }: any) =>
      ReactLib.createElement('SafeAreaProvider', null, children),
    SafeAreaView: ({ children, ...props }: any) =>
      ReactLib.createElement('SafeAreaView', props, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('expo-status-bar', () => {
  const ReactLib = require('react');
  return {
    StatusBar: (props: any) => ReactLib.createElement('StatusBar', props),
  };
});

jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn(async () => mockInitialUrl),
  addEventListener: jest.fn(
    (_type: string, handler: (e: { url: string }) => void) => {
      mockLinkingListeners.add(handler);
      return {
        remove: () => mockLinkingListeners.delete(handler),
      };
    },
  ),
  openURL: (url: string) => mockOpenURL(url),
  openSettings: () => mockOpenSettings(),
}));

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreData.set(key, value);
  }),
  getItemAsync: jest.fn(async (key: string) => {
    return mockSecureStoreData.get(key) ?? null;
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreData.delete(key);
  }),
}));

jest.mock('@preeternal/react-native-cookie-manager', () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (url: string) => {
      return mockCookieStore.get(url) ?? {};
    }),
    set: jest.fn(async (url: string, cookie: any) => {
      const existing = mockCookieStore.get(url) ?? {};
      existing[cookie.name] = cookie;
      mockCookieStore.set(url, existing);
      return true;
    }),
    clearAll: jest.fn(async () => {
      mockCookieStore.clear();
      return true;
    }),
    flush: jest.fn(async () => undefined),
  },
}));

let mockWebViewMountCount = 0;
const mockWebViewReload = jest.fn();
const mockWebViewGoBack = jest.fn();
const mockWebViewClearCache = jest.fn();
const mockWebViewInjectJavaScript = jest.fn();

jest.mock('react-native-webview', () => {
  const ReactLib = require('react');
  const WebView = ReactLib.forwardRef((props: any, ref: any) => {
    ReactLib.useEffect(() => {
      mockWebViewMountCount++;
    }, []);
    ReactLib.useImperativeHandle(ref, () => ({
      reload: mockWebViewReload,
      goBack: mockWebViewGoBack,
      clearCache: mockWebViewClearCache,
      injectJavaScript: mockWebViewInjectJavaScript,
      stopLoading: jest.fn(),
    }));
    return ReactLib.createElement('WebView', props);
  });
  return { WebView };
});

import App from '../App';
import {
  clearNativeActionNotification,
  clearWebData,
  configureNativeKeepAlive,
  requestNativeNotificationPermission,
  syncNativeActionNotification,
} from '../src/services/webData';
import {
  CLOSED_HANDLE_TOUCH_LEFT,
  CLOSED_HANDLE_TOUCH_WIDTH,
  HANDLE_LINE_HEIGHT,
  HANDLE_LINE_WIDTH,
  HANDLE_TOUCH_ZONE_HEIGHT,
  LeftNavigationDrawer,
} from '../src/components/LeftNavigationDrawer';
import { RemoteWebView } from '../src/components/RemoteWebView';
import { resumeSessionPersistence } from '../src/services/sessionVault';
import { SECURE_STORE_META_KEY } from '../src/constants/config';
import {
  backupCookiesFromWebView,
  saveLastActiveUrl,
} from '../src/services/sessionVault';
import { computeDrawerWidth, isTabletViewport } from '../src/utils/layout';
import {
  DRAWER_CLOSE_SETTLE_DELAY_MS,
  SCROLL_END_SETTLE_DELAY_MS,
  THREAD_SELECT_REORDER_DELAY_MS,
} from '../src/utils/sidebarOrder';

describe('End-to-End <App /> Flow', () => {
  beforeEach(() => {
    resumeSessionPersistence();
    mockSecureStoreData.clear();
    mockCookieStore.clear();
    mockAppStateListeners.clear();
    mockLinkingListeners.clear();
    mockBackPressListeners.clear();
    mockInitialUrl = null;
    mockNextTimingInterrupted = false;
    mockWindowDimensions = { width: 390, height: 844 };
    mockOpenURL.mockClear();
    mockWebViewReload.mockClear();
    mockWebViewGoBack.mockClear();
    mockWebViewClearCache.mockClear();
  });

  it('hydrates vaulted Google cookies on cold start, handles Google Login & 2FA backgrounding, navigates via CLI handoff & deep links, and wipes vault on Sign Out', async () => {
    // 1. Seed initial Google session cookies into the encrypted SecureStore vault
    mockCookieStore.set('https://antigravity.google.com', {
      SID: {
        name: 'SID',
        value: 'initial-sid-cookie',
        domain: '.google.com',
        path: '/',
        secure: true,
        httpOnly: true,
      },
      '__Secure-1PSID': {
        name: '__Secure-1PSID',
        value: 'initial-1psid-cookie',
        domain: '.google.com',
        path: '/',
        secure: true,
        httpOnly: true,
      },
    });
    await backupCookiesFromWebView();
    await saveLastActiveUrl(
      'https://antigravity.google.com/r/saved-workstation',
    );
    mockSecureStoreData.set('agy_intro_tour_seen_v1', 'true');

    // Simulate OS evicting WebView cookies while app was killed
    mockCookieStore.clear();
    expect(mockCookieStore.size).toBe(0);

    // 2. Cold-boot <App />
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<App />);
    });

    // Verify cookies were hydrated into CookieManager BEFORE WebView mounted
    expect(
      mockCookieStore.get('https://antigravity.google.com')?.SID?.value,
    ).toBe('initial-sid-cookie');

    const webView = tree.root.findByType('WebView' as any);
    expect(webView.props.source.uri).toBe(
      'https://antigravity.google.com/r/saved-workstation',
    );
    expect(webView.props.userAgent).toContain('Safari/604.1');
    expect(webView.props.sharedCookiesEnabled).toBe(true);
    expect(webView.props.thirdPartyCookiesEnabled).toBe(true);

    // 3. Simulate redirect to Google Sign-In (`accounts.google.com`)
    await act(async () => {
      webView.props.onNavigationStateChange({
        url: 'https://accounts.google.com/v3/signin/identifier',
        loading: false,
        canGoBack: true,
      });
    });

    const allTextsDuringAuth = tree.root
      .findAllByType('Text' as any)
      .map((node) => node.props.children);
    expect(allTextsDuringAuth).toContain(
      'Google Sign-In active — your session will be saved automatically',
    );

    // 4. Simulate user switching to Google Authenticator app (`AppState` -> 'background')
    mockCookieStore.set('https://accounts.google.com', {
      LSID: {
        name: 'LSID',
        value: 'fresh-2fa-lsid',
        domain: 'accounts.google.com',
        path: '/',
      },
    });

    await act(async () => {
      for (const listener of mockAppStateListeners) {
        listener('background');
      }
    });

    // WebView stays mounted and cookies are backed up to SecureStore
    expect(tree.root.findAllByType('WebView' as any).length).toBe(1);
    const metaAfter2FA = JSON.parse(
      mockSecureStoreData.get(SECURE_STORE_META_KEY)!,
    );
    expect(metaAfter2FA.cookieCount).toBe(3);

    // 5. Simulate completing Google Sign-In and landing on Antigravity Remote dashboard
    await act(async () => {
      webView.props.onNavigationStateChange({
        url: 'https://antigravity.google.com/',
        loading: false,
        canGoBack: true,
      });
    });

    const allTextsAfterAuth = tree.root
      .findAllByType('Text' as any)
      .map((node) => node.props.children);
    expect(allTextsAfterAuth).not.toContain(
      'Google Sign-In active — your session will be saved automatically',
    );

    // 6. Because Antigravity's native sidebar is hidden, authenticating onto `/` (no thread)
    // opens our native Inbox drawer automatically; verify old floating pill is absent and
    // switch to Settings mode, expand machine link input, and paste CLI output.
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TouchableOpacity' as any) &&
          node.props.accessibilityLabel === 'Open Antigravity Remote controls',
      ),
    ).toHaveLength(0);
    expect(tree.root.findByType(LeftNavigationDrawer).props.visible).toBe(true);

    const settingsModeBtn = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Drawer mode Settings',
    )[0];
    await act(async () => {
      settingsModeBtn.props.onPress();
    });

    // Cookie-plumbing jargon is removed; machine link input starts collapsed until tapped
    const settingsTexts = tree.root
      .findAllByType('Text' as any)
      .map((node) => node.props.children);
    expect(settingsTexts).not.toContain('SESSION VAULT STATUS');
    expect(
      settingsTexts.some(
        (text) =>
          typeof text === 'string' && text.includes('cookies on this device'),
      ),
    ).toBe(false);
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TextInput' as any) &&
          node.props.accessibilityLabel === 'Machine link or ID',
      ),
    ).toHaveLength(0);

    const toggleHandoffBtn = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Toggle machine link input',
    )[0];
    await act(async () => {
      toggleHandoffBtn.props.onPress();
    });

    const handoffInput = tree.root.findAll(
      (node) =>
        node.type === ('TextInput' as any) &&
        node.props.accessibilityLabel === 'Machine link or ID',
    )[0];
    await act(async () => {
      handoffInput.props.onChangeText(
        'Remote control on for this session.\nOpen https://antigravity.google.com/r/devbox-swift-falcon?p=c%2F777 on another device',
      );
    });

    const goButton = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Connect to machine',
    )[0];

    await act(async () => {
      goButton.props.onPress();
    });

    const updatedWebView = tree.root.findByType('WebView' as any);
    expect(updatedWebView.props.source.uri).toBe(
      'https://antigravity.google.com/r/devbox-swift-falcon?p=c%2F777',
    );

    // 7. Verify external links open in system browser while allow-listed links stay in-app
    let allowInApp = false;
    let allowExternal = true;
    await act(async () => {
      allowInApp = updatedWebView.props.onShouldStartLoadWithRequest({
        url: 'https://antigravity.google.com/r/another-box',
      });
      allowExternal = updatedWebView.props.onShouldStartLoadWithRequest({
        url: 'https://github.com/google-antigravity/antigravity-sdk-python',
      });
    });

    expect(allowInApp).toBe(true);
    expect(allowExternal).toBe(false);
    expect(mockOpenURL).toHaveBeenCalledWith(
      'https://github.com/google-antigravity/antigravity-sdk-python',
    );

    // 8. Simulate incoming OS Deep Link (`antigravity-remote://r/deep-linked-host`)
    //    Empty workstation deep link keeps/opens the native drawer so the user never lands on a blank screen
    await act(async () => {
      for (const listener of mockLinkingListeners) {
        listener({ url: 'antigravity-remote://r/deep-linked-host' });
      }
    });

    expect(tree.root.findByType('WebView' as any).props.source.uri).toBe(
      'https://antigravity.google.com/r/deep-linked-host',
    );
    expect(
      tree.root.findByType(LeftNavigationDrawer).props.visible,
    ).toBe(true);

    // Close the drawer to enter the workspace view before testing keyboard handling
    await act(async () => {
      tree.root.findByType(LeftNavigationDrawer).props.onClose();
    });

    // 8b. Simulate software keyboard opening when focusing the bottom chat box
    await act(async () => {
      for (const listener of mockKeyboardShowListeners) {
        listener({ endCoordinates: { height: 336 } });
      }
    });

    // Verify closed left-drawer handle STAYS VISIBLE and interactive while typing above the keyboard (Item 2)
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TouchableOpacity' as any) &&
          node.props.accessibilityLabel === 'Open Antigravity drawer',
      ).length,
    ).toBe(1);
    expect(mockWebViewInjectJavaScript).toHaveBeenCalled();

    // Simulate keyboard closing
    await act(async () => {
      for (const listener of mockKeyboardHideListeners) {
        listener();
      }
    });

    const restoredDrawerHandle = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    expect(restoredDrawerHandle).toBeDefined();

    // 9. Test Sign Out flow: wipes CookieManager, SecureStore chunks, and resets WebView
    await act(async () => {
      restoredDrawerHandle.props.onPress();
    });

    const settingsModeBtnForSignOut = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Drawer mode Settings',
    )[0];
    await act(async () => {
      settingsModeBtnForSignOut.props.onPress();
    });

    const signOutTrigger = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node
          .findAllByType('Text' as any)
          .some((t) => t.props.children === 'Sign Out of Google Account'),
    )[0];

    await act(async () => {
      signOutTrigger.props.onPress();
    });

    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (t) =>
            t.props.children ===
            'Sign out of your Google account on this device?',
        ),
    ).toBe(true);

    const confirmSignOutBtn = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node
          .findAllByType('Text' as any)
          .some((t) => t.props.children === 'Confirm Sign Out'),
    )[0];

    await act(async () => {
      await confirmSignOutBtn.props.onPress();
    });

    expect(mockCookieStore.size).toBe(0);
    expect(mockSecureStoreData.get(SECURE_STORE_META_KEY)).toBeUndefined();
    expect(clearWebData).toHaveBeenCalled();
    expect(tree.root.findByType('WebView' as any).props.source.uri).toBe(
      'https://antigravity.google.com',
    );

    // 10. Simulate encountering Google's CookieMismatch error screen and verify automatic self-healing
    mockCookieStore.set('https://accounts.google.com', {
      SID: { name: 'SID', value: 'corrupted-sid', domain: '.google.com' },
    });

    const currentWv = tree.root.findByType('WebView' as any);
    await act(async () => {
      currentWv.props.onNavigationStateChange({
        url: 'https://accounts.google.com/CookieMismatch',
        loading: false,
        canGoBack: false,
      });
    });

    // Corrupted cookies are automatically wiped and WebView remounts cleanly at dashboard URL
    expect(mockCookieStore.size).toBe(0);
    expect(tree.root.findByType('WebView' as any).props.source.uri).toBe(
      'https://antigravity.google.com',
    );
    await act(async () => tree.unmount());
  });
});

describe('Session and navigation regressions', () => {
  let tree: ReactTestRenderer;
  beforeEach(async () => {
    resumeSessionPersistence();
    mockSecureStoreData.clear();
    mockSecureStoreData.set('agy_intro_tour_seen_v1', 'true');
    mockCookieStore.clear();
    mockAppStateListeners.clear();
    mockKeyboardShowListeners.clear();
    mockKeyboardHideListeners.clear();
    mockLinkingListeners.clear();
    mockBackPressListeners.clear();
    mockInitialUrl = null;
    mockWebViewMountCount = 0;
    mockOpenURL.mockClear();
    mockOpenSettings.mockClear();
    mockWebViewReload.mockClear();
    mockWebViewInjectJavaScript.mockClear();
    mockPermissionsCheck.mockReset().mockResolvedValue(false);
    mockPermissionsRequest.mockReset().mockResolvedValue('granted');
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'ios';
    RNPlatform.Version = 34;
    (clearWebData as jest.Mock).mockReset().mockResolvedValue(undefined);
    (configureNativeKeepAlive as jest.Mock)
      .mockReset()
      .mockResolvedValue(undefined);
    (syncNativeActionNotification as jest.Mock)
      .mockReset()
      .mockResolvedValue(undefined);
    (clearNativeActionNotification as jest.Mock)
      .mockReset()
      .mockResolvedValue(undefined);
    (requestNativeNotificationPermission as jest.Mock)
      .mockReset()
      .mockResolvedValue(true);
    await act(async () => {
      tree = renderer.create(<App />);
    });
  });
  afterEach(async () => {
    await act(async () => tree.unmount());
  });
  const webView = () => tree.root.findByType('WebView' as any);
  const controls = () => tree.root.findByType(LeftNavigationDrawer);
  const navigate = async (url: string, loading = false) => {
    await act(async () =>
      webView().props.onNavigationStateChange({
        url,
        loading,
        canGoBack: true,
      }),
    );
  };

  it('does not replace the saved vault with an empty snapshot before initial hydration', async () => {
    await act(async () => tree.unmount());
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'saved-session', domain: '.google.com' },
    });
    await backupCookiesFromWebView();
    mockCookieStore.clear();
    const committed = mockSecureStoreData.get(SECURE_STORE_META_KEY);
    const onConsumed = jest.fn();
    await act(async () => {
      tree = renderer.create(
        <RemoteWebView
          incomingDeepLinkUrl={null}
          isInitialUrlResolved={false}
          onDeepLinkConsumed={onConsumed}
        />,
      );
    });
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('active');
      for (const listener of mockAppStateListeners) listener('background');
    });
    expect(mockSecureStoreData.get(SECURE_STORE_META_KEY)).toBe(committed);
    await act(async () =>
      tree.update(
        <RemoteWebView
          incomingDeepLinkUrl={null}
          isInitialUrlResolved={true}
          onDeepLinkConsumed={onConsumed}
        />,
      ),
    );
    expect(
      mockCookieStore.get('https://antigravity.google.com')?.SID.value,
    ).toBe('saved-session');
  });

  it('navigates to the original source again after an in-page navigation', async () => {
    await act(async () =>
      controls().props.onNavigateToUrl('https://antigravity.google.com'),
    );
    const mounts = mockWebViewMountCount;
    await navigate('https://antigravity.google.com/r/browser-session');
    await act(async () =>
      controls().props.onNavigateToUrl('https://antigravity.google.com'),
    );
    expect(webView().props.source.uri).toBe('https://antigravity.google.com/');
    expect(mockWebViewMountCount).toBe(mounts + 1);
  });

  it('keeps the current native page mounted and reloads it after a network error', async () => {
    await navigate('https://accounts.google.com/v3/signin/challenge/totp');
    const mounts = mockWebViewMountCount;
    await act(async () => webView().props.onError({ nativeEvent: {} }));
    expect(tree.root.findAllByType('WebView' as any)).toHaveLength(1);
    await act(async () => controls().props.onReloadSession());
    expect(mockWebViewMountCount).toBe(mounts);
    expect(mockWebViewReload).toHaveBeenCalledTimes(1);
  });

  it('does not clear sessions for a query string or a subframe error page', async () => {
    const count = (clearWebData as jest.Mock).mock.calls.length;
    await act(async () => {
      expect(
        webView().props.onShouldStartLoadWithRequest({
          url: 'https://antigravity.google.com/r/box?message=CookieMismatch',
          isTopFrame: true,
        }),
      ).toBe(true);
      expect(
        webView().props.onShouldStartLoadWithRequest({
          url: 'https://accounts.google.com/CookieMismatch',
          isTopFrame: false,
        }),
      ).toBe(true);
    });
    expect(clearWebData).toHaveBeenCalledTimes(count);
  });

  it('routes every URL through the policy and hands off only external HTTPS documents', async () => {
    expect(webView().props.originWhitelist).toEqual(['*']);
    await act(async () => {
      for (const url of [
        'http://example.com',
        'intent://example.com',
        'file:///tmp/test',
        'javascript:alert(1)',
        'blob:https://evil.example/id',
      ]) {
        expect(
          webView().props.onShouldStartLoadWithRequest({
            url,
            isTopFrame: true,
          }),
        ).toBe(false);
      }
      expect(
        webView().props.onShouldStartLoadWithRequest({
          url: 'about:blank',
          isTopFrame: true,
        }),
      ).toBe(false);
      expect(
        webView().props.onShouldStartLoadWithRequest({
          url: 'about:blank',
          isTopFrame: false,
        }),
      ).toBe(true);
      expect(
        webView().props.onShouldStartLoadWithRequest({
          url: 'https://www.google.com/recaptcha/api2/anchor',
          isTopFrame: false,
        }),
      ).toBe(true);
      expect(
        webView().props.onShouldStartLoadWithRequest({
          url: 'https://antigravity.static.usercontent.goog/web/1.0.20260910010023/?iframe=true',
          isTopFrame: false,
        }),
      ).toBe(true);
    });
    expect(mockOpenURL).not.toHaveBeenCalled();
    await act(async () => {
      expect(
        webView().props.onShouldStartLoadWithRequest({
          url: 'https://antigravity.static.usercontent.goog/web/1.0.20260910010023/?iframe=true',
          isTopFrame: true,
        }),
      ).toBe(false);
    });
    expect(mockOpenURL).toHaveBeenCalledWith(
      'https://antigravity.static.usercontent.goog/web/1.0.20260910010023/?iframe=true',
    );
    mockOpenURL.mockClear();
    await act(async () => {
      expect(
        webView().props.onShouldStartLoadWithRequest({
          url: 'https://storage.googleapis.com/untrusted/index.html',
          isTopFrame: true,
        }),
      ).toBe(false);
    });
    expect(mockOpenURL).toHaveBeenCalledWith(
      'https://storage.googleapis.com/untrusted/index.html',
    );
  });

  it('unmounts the WebView during cleanup and keeps it closed on failure until retry succeeds', async () => {
    (clearWebData as jest.Mock).mockRejectedValueOnce(
      new Error('Deletion failed'),
    );
    await act(async () => controls().props.onSignOut());
    expect(tree.root.findAllByType('WebView' as any)).toHaveLength(0);
    expect(
      tree.root
        .findAllByType('Text' as any)
        .some((node) => node.props.children === 'Sign-out needs attention'),
    ).toBe(true);
    const retry = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) =>
        node
          .findAllByType('Text' as any)
          .some((text) => text.props.children === 'Retry sign-out'),
      )!;
    await act(async () => retry.props.onPress());
    expect(tree.root.findAllByType('WebView' as any)).toHaveLength(1);
    expect(webView().props.source.uri).toBe('https://antigravity.google.com');
    expect(clearWebData).toHaveBeenCalledTimes(2);
  });

  it('does not mount the new WebView until native website-data deletion completes', async () => {
    let finish!: () => void;
    const deletion = new Promise<void>((resolve) => {
      finish = resolve;
    });
    (clearWebData as jest.Mock).mockImplementationOnce(() => deletion);
    await act(async () => controls().props.onSignOut());
    expect(tree.root.findAllByType('WebView' as any)).toHaveLength(0);
    await act(async () => finish());
    expect(tree.root.findAllByType('WebView' as any)).toHaveLength(1);
  });

  it('caps automatic recovery across loading-dashboard redirects', async () => {
    for (let i = 0; i < 3; i++) {
      await act(async () =>
        webView().props.onShouldStartLoadWithRequest({
          url: 'https://accounts.google.com/CookieMismatch',
          isTopFrame: true,
        }),
      );
      if (i < 2) await navigate('https://antigravity.google.com/', true);
    }
    expect(clearWebData).toHaveBeenCalledTimes(2);
    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (node) =>
            typeof node.props.children === 'string' &&
            node.props.children.startsWith(
              'Automatic sign-in recovery stopped',
            ),
        ),
    ).toBe(true);
  });

  it('resets recovery budget after a completed dashboard with an authenticated session', async () => {
    for (let i = 0; i < 2; i++) {
      await act(async () =>
        webView().props.onShouldStartLoadWithRequest({
          url: 'https://accounts.google.com/CookieMismatch',
          isTopFrame: true,
        }),
      );
      await navigate('https://antigravity.google.com/', true);
    }
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'fresh-session', domain: '.google.com' },
    });
    await navigate('https://antigravity.google.com/', false);
    await act(async () =>
      webView().props.onShouldStartLoadWithRequest({
        url: 'https://accounts.google.com/CookieMismatch',
        isTopFrame: true,
      }),
    );
    expect(clearWebData).toHaveBeenCalledTimes(3);
  });

  it('opens the Privacy Policy and Open Source links in the external browser from the left Session drawer', async () => {
    const drawerHandle = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    await act(async () => {
      drawerHandle.props.onPress();
    });
    const privacyLink = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Privacy Policy')!;
    const termsLink = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Terms of Service')!;
    const repoLink = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) => node.props.accessibilityLabel === 'Open Source Repository',
      )!;
    await act(async () => {
      privacyLink.props.onPress();
      termsLink.props.onPress();
      repoLink.props.onPress();
    });
    expect(mockOpenURL).toHaveBeenCalledWith(
      'https://frictionventures.com/antigravity-remote/privacy-policy',
    );
    expect(mockOpenURL).toHaveBeenCalledWith(
      'https://frictionventures.com/antigravity-remote/terms-of-service',
    );
    expect(mockOpenURL).toHaveBeenCalledWith(
      'https://github.com/marcus-friction/antigravity-remote',
    );
  });

  it('wakes authenticated sessions immediately on foreground resume and syncs keep-alive controls', async () => {
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'android';
    RNPlatform.Version = 34;

    // While unauthenticated on Google Sign-In, native keep-alive and POST_NOTIFICATIONS stay inactive
    await navigate('https://accounts.google.com/v3/signin/identifier', false);
    expect(configureNativeKeepAlive).toHaveBeenLastCalledWith(false, 0, false);
    expect(mockPermissionsRequest).not.toHaveBeenCalled();

    // Default is Off (opt-in via intro tour or Settings): signing in keeps keep-alive inactive and does NOT prematurely request POST_NOTIFICATIONS
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'live-session', domain: '.google.com' },
    });
    await navigate('https://antigravity.google.com/r/workstation-1', false);

    expect(configureNativeKeepAlive).toHaveBeenLastCalledWith(false, 0, false);
    expect(mockPermissionsRequest).not.toHaveBeenCalled();
    mockWebViewInjectJavaScript.mockClear();

    // Brief iOS/Android inactive peek without backgrounding does not spam wakeup events on authenticated pages
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('inactive');
      for (const listener of mockAppStateListeners) listener('active');
    });
    expect(
      mockWebViewInjectJavaScript.mock.calls.some(
        ([script]) =>
          typeof script === 'string' && script.includes("new Event('online')"),
      ),
    ).toBe(false);

    await act(async () => {
      for (const listener of mockAppStateListeners) listener('background');
      for (const listener of mockAppStateListeners) listener('active');
    });

    expect(
      mockWebViewInjectJavaScript.mock.calls.some(
        ([script]) =>
          typeof script === 'string' &&
          script.includes("new Event('online')") &&
          script.includes("new Event('focus')") &&
          !script.includes('pageshow'),
      ),
    ).toBe(true);

    // Returning authenticated onto a non-thread workstation route automatically has our Inbox drawer open;
    // switch to Settings mode, verify Off default guidance, and opt in ('5m' -> '60m' -> 'Off')
    expect(controls().props.visible).toBe(true);
    const settingsModeBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Drawer mode Settings')!;
    await act(async () => {
      settingsModeBtn.props.onPress();
    });

    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (node) =>
            typeof node.props.children === 'string' &&
            node.props.children.includes(
              'Avoid reconnecting while switching to 2FA',
            ),
        ),
    ).toBe(true);
    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (node) =>
            typeof node.props.children === 'string' &&
            node.props.children.includes('Off (no background battery use)'),
        ),
    ).toBe(true);

    const fiveChip = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Keep-alive 5m')!;
    expect(fiveChip).toBeDefined();
    await act(async () => {
      fiveChip.props.onPress();
    });
    expect(configureNativeKeepAlive).toHaveBeenLastCalledWith(true, 5, true);
    expect(mockPermissionsCheck).toHaveBeenCalledWith(
      'android.permission.POST_NOTIFICATIONS',
    );
    expect(mockPermissionsRequest).toHaveBeenCalledWith(
      'android.permission.POST_NOTIFICATIONS',
    );

    const sixtyChip = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Keep-alive 60m')!;
    expect(sixtyChip).toBeDefined();
    await act(async () => {
      sixtyChip.props.onPress();
    });
    expect(configureNativeKeepAlive).toHaveBeenLastCalledWith(true, 60, true);
    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (node) =>
            typeof node.props.children === 'string' &&
            node.props.children.includes('Active for up to 60m'),
        ),
    ).toBe(true);

    const offChip = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Keep-alive Off')!;
    expect(offChip).toBeDefined();
    await act(async () => {
      offChip.props.onPress();
    });
    expect(configureNativeKeepAlive).toHaveBeenLastCalledWith(false, 0, false);
    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (node) =>
            typeof node.props.children === 'string' &&
            node.props.children.includes('Off (no background battery use)'),
        ),
    ).toBe(true);

    // Verify iOS 'On (~30s)' chip passes a non-zero duration when toggled back on from Off
    RNPlatform.OS = 'ios';
    await act(async () => {
      tree.update(<App />);
    });
    const iosOnChip = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Keep-alive On')!;
    expect(iosOnChip).toBeDefined();
    await act(async () => {
      iosOnChip.props.onPress();
    });
    expect(configureNativeKeepAlive).toHaveBeenLastCalledWith(true, 30, true);

    // Sign Out stops active native keep-alive immediately and resets preference back to default Off (0)
    await act(async () => {
      await controls().props.onSignOut();
    });
    expect(controls().props.keepAliveMinutes).toBe(0);
    expect(configureNativeKeepAlive).toHaveBeenLastCalledWith(false, 0, false);
  });

  it('connects Inbox empty-state link action, Inbox Machines shortcut, Reload Current Page, and human connection status', async () => {
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'ux-session', domain: '.google.com' },
    });
    await navigate('https://antigravity.google.com/r/studio-mac', false);

    // 1. Deliver an empty snapshot (`instances: []`), open drawer in Inbox ->
    // tapping "Open Link or Machine ID" switches to Settings with the link input already expanded.
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/studio-mac',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_264_000_000,
            instances: [],
          }),
        },
      });
    });

    // Drawer auto-opened on Inbox after landing on non-thread route `/r/studio-mac`
    expect(controls().props.visible).toBe(true);
    // Complete refresh response with 0 connected machines
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/studio-mac',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_264_500_000,
            instances: [],
          }),
        },
      });
    });

    const emptyLinkBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel === 'Open machine link from Inbox',
      )!;
    expect(emptyLinkBtn).toBeDefined();
    await act(async () => {
      emptyLinkBtn.props.onPress();
    });

    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TextInput' as any) &&
          node.props.accessibilityLabel === 'Machine link or ID',
      ),
    ).toHaveLength(1);

    // 2. Tapping "Reload Current Page" reloads WebView and closes the drawer
    mockWebViewReload.mockClear();
    const reloadBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Reload current page')!;
    await act(async () => {
      reloadBtn.props.onPress();
    });
    expect(mockWebViewReload).toHaveBeenCalledTimes(1);
    expect(controls().props.visible).toBe(false);

    // 3. Deliver 1 connected machine snapshot -> verify human status in Settings
    // and one-tap "Machines" navigation right inside Inbox.
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/studio-mac',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_265_000_000,
            instances: [{ uuid: 'studio-mac', name: 'Studio Mac', status: 1 }],
          }),
        },
      });
    });

    const openBtn2 = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    await act(async () => {
      openBtn2.props.onPress();
    });

    const settingsModeBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Drawer mode Settings')!;
    await act(async () => {
      settingsModeBtn.props.onPress();
    });
    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (node) =>
            node.props.children === 'Signed in • 1 machine online (Studio Mac)',
        ),
    ).toBe(true);

    // Switch back to Inbox and open All Machines overview from the header workstation selector menu
    const inboxModeBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Drawer mode Inbox')!;
    await act(async () => {
      inboxModeBtn.props.onPress();
    });
    const workstationSelectorBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Select workstation')!;
    expect(
      workstationSelectorBtn
        .findAllByType('Text' as any)
        .map((t) => t.props.children),
    ).toContain('Studio Mac');
    await act(async () => {
      workstationSelectorBtn.props.onPress();
    });
    const inboxMachinesBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel === 'Open All Machines overview',
      )!;
    await act(async () => {
      inboxMachinesBtn.props.onPress();
    });
    expect(controls().props.visible).toBe(false);
    expect(webView().props.source.uri).toBe('https://antigravity.google.com/');
  });

  it('wipes stale workstation URL and keep-alive settings before mounting when recovering an interrupted sign-out', async () => {
    await act(async () => {
      tree.unmount();
    });
    mockSecureStoreData.set('agy_session_cleanup_pending', 'true');
    mockSecureStoreData.set(
      'agy_last_active_url_v1',
      'https://antigravity.google.com/r/wiped-workstation',
    );
    mockSecureStoreData.set('agy_keep_alive_minutes_v1', '60');

    await act(async () => {
      tree = renderer.create(<App />);
    });

    expect(webView().props.source.uri).toBe('https://antigravity.google.com');
    expect(controls().props.keepAliveMinutes).toBe(0);
    expect(controls().props.actionNotificationMode).toBe('off');
    expect(mockSecureStoreData.has('agy_session_cleanup_pending')).toBe(false);
    expect(mockSecureStoreData.has('agy_last_active_url_v1')).toBe(false);
    expect(mockSecureStoreData.has('agy_keep_alive_minutes_v1')).toBe(false);
    expect(mockSecureStoreData.has('agy_action_notifications_v1')).toBe(false);
  });

  it('auto-recovers killed WebView render processes at the active URL and caps crash loops', async () => {
    await navigate('https://antigravity.google.com/r/resilient-box', false);
    const initialMounts = mockWebViewMountCount;

    // 3 background process evictions auto-remount right at the active workstation URL
    for (let attempt = 1; attempt <= 3; attempt++) {
      await act(async () => {
        webView().props.onRenderProcessGone({ nativeEvent: { didCrash: false } });
      });
      expect(mockWebViewMountCount).toBe(initialMounts + attempt);
      expect(webView().props.source.uri).toBe(
        'https://antigravity.google.com/r/resilient-box',
      );
    }

    // 4th rapid termination within 30s halts auto-loop and shows manual Reconnect
    await act(async () => {
      webView().props.onContentProcessDidTerminate({ nativeEvent: {} });
    });
    expect(mockWebViewMountCount).toBe(initialMounts + 3);
    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (node) =>
            node.props.children ===
            'The remote session view stopped unexpectedly. Tap Reconnect to reload.',
        ),
    ).toBe(true);

    // Tapping Reconnect recreates the dead WebView instance cleanly
    const reconnectBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) =>
        node
          .findAllByType('Text' as any)
          .some((t) => t.props.children === 'Reconnect'),
      )!;
    await act(async () => {
      reconnectBtn.props.onPress();
    });
    expect(mockWebViewMountCount).toBe(initialMounts + 4);
    expect(webView().props.source.uri).toBe(
      'https://antigravity.google.com/r/resilient-box',
    );

    // Trigger another 4-crash halt and verify manual LeftNavigationDrawer navigation also clears dead-renderer state
    for (let attempt = 1; attempt <= 4; attempt++) {
      await act(async () => {
        webView().props.onRenderProcessGone({ nativeEvent: { didCrash: true } });
      });
    }
    const mountsAfterSecondHalt = mockWebViewMountCount;
    await act(async () => {
      controls().props.onNavigateToUrl('https://antigravity.google.com');
    });
    expect(mockWebViewMountCount).toBe(mountsAfterSecondHalt + 1);
    mockWebViewReload.mockClear();
    await act(async () => {
      controls().props.onReloadSession();
    });
    expect(mockWebViewReload).toHaveBeenCalledTimes(1);
  });

  it('aggregates cross-machine threads in the pull-in left Inbox drawer, preserves back-gesture edge gap and matching handle geometry, and wipes state on Sign Out', async () => {
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'android';
    RNPlatform.Version = 34;
    await act(async () => {
      tree.unmount();
    });
    await act(async () => {
      tree = renderer.create(<App />);
    });

    // Verify back-gesture-safe gap (>= 20dp) and shared 4px × 112px handle geometry
    expect(CLOSED_HANDLE_TOUCH_LEFT).toBeGreaterThanOrEqual(20);
    expect(HANDLE_LINE_WIDTH).toBe(4);
    expect(HANDLE_LINE_HEIGHT).toBe(112);

    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'inbox-session', domain: '.google.com' },
    });
    await navigate('https://antigravity.google.com/r/workstation-1?p=c%2Factive-1', false);

    // 1. Bridge messages from untrusted or auth origins must be ignored
    const spoofedPayload = JSON.stringify({
      type: 'AGY_INBOX_SNAPSHOT',
      fetchedAtMs: 1_762_265_000_000,
      instances: [
        {
          uuid: 'spoofed-box',
          name: 'Spoofed',
          status: 1,
          trajectories: {
            'spoofed-thread': {
              summary: 'Spoofed approval',
              waitingSteps: [{ step: {} }],
            },
          },
        },
      ],
    });
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://evil.example/attack',
          data: spoofedPayload,
        },
      });
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://accounts.google.com/v3/signin',
          data: spoofedPayload,
        },
      });
    });

    const closedHandleBefore = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    expect(closedHandleBefore).toBeDefined();
    expect(closedHandleBefore.props.accessibilityHint).toBe(
      'Open Antigravity drawer',
    );
    expect(controls().props.attentionCount).toBe(0);

    // 2. Receive verified snapshot from antigravity.google.com across 2 workstations
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Factive-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_265_000_000,
            activeUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Factive-1',
            instances: [
              {
                uuid: 'workstation-1',
                name: 'Primary Laptop',
                status: 1,
                trajectories: {
                  'approval-local': {
                    summary: 'Deploy mobile release',
                    waitingSteps: [
                      {
                        step: {
                          runCommand: {
                            commandLine: './gradlew bundleRelease',
                          },
                        },
                      },
                    ],
                    lastModifiedTime: '2026-11-04T14:20:00Z',
                  },
                  'idle-local': {
                    summary: 'Refactor auth helper',
                    status: 1,
                    lastModifiedTime: '2026-11-04T14:05:00Z',
                    lastUserViewTime: '2026-11-04T14:06:00Z',
                  },
                },
              },
              {
                uuid: 'workstation-2',
                name: 'Cloud GPU Box',
                status: 1,
                trajectories: {
                  'unread-remote': {
                    summary: 'Evaluate benchmark metrics',
                    status: 1,
                    lastModifiedTime: '2026-11-04T14:18:00Z',
                    lastUserInputTime: '2026-11-04T14:10:00Z',
                  },
                },
              },
            ],
          }),
        },
      });
    });

    // Closed handle reflects 2 threads needing attention without any bottom-right pill
    expect(controls().props.attentionCount).toBe(2);
    const closedHandleAfter = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    expect(closedHandleAfter.props.accessibilityHint).toBe(
      'Open Antigravity drawer (2 need attention)',
    );

    // 3. Multi-frame gesture regression: pulling the closed handle right must NEVER
    // unmount the active responder mid-gesture or leave an invisible overlay eating touches.
    const findClosedDragZone = () =>
      tree.root.findAll(
        (node) =>
          node.type === ('View' as any) &&
          node.props.testID === 'closed-drawer-handle-zone',
      )[0];

    const closedDragZoneInitial = findClosedDragZone();
    expect(closedDragZoneInitial).toBeDefined();
    expect(
      closedDragZoneInitial.props.onMoveShouldSetPanResponderCapture(
        {},
        { dx: 18, dy: 2 },
      ),
    ).toBe(true);
    expect(
      closedDragZoneInitial.props.onMoveShouldSetPanResponderCapture(
        {},
        { dx: 3, dy: 1 },
      ),
    ).toBe(false);

    // 3a. Cancelled short drag across separate React commits:
    await act(async () => {
      closedDragZoneInitial.props.onPanResponderGrant();
    });

    // Responder MUST remain mounted in the live tree after `isDraggingOpen` commits,
    // and the preview drawer overlay MUST stay `pointerEvents="none"` while `visible === false`.
    const closedDragZoneMidShortDrag = findClosedDragZone();
    expect(closedDragZoneMidShortDrag).toBe(closedDragZoneInitial);
    expect(closedDragZoneMidShortDrag.props.pointerEvents).toBe('auto');
    const findBackdropOverlayContainer = () => {
      const backdrop = tree.root
        .findAllByType('Pressable' as any)
        .find((node) => node.props.accessibilityLabel === 'Close drawer backdrop');
      let cursor = backdrop?.parent ?? null;
      while (cursor && cursor.props.pointerEvents === undefined) {
        cursor = cursor.parent;
      }
      return cursor;
    };
    expect(findBackdropOverlayContainer()?.props.pointerEvents).toBe('none');

    await act(async () => {
      closedDragZoneMidShortDrag.props.onPanResponderMove(
        {},
        { dx: 12, dy: 1, vx: 0.05 },
      );
    });
    await act(async () => {
      closedDragZoneMidShortDrag.props.onPanResponderRelease(
        {},
        { dx: 12, dy: 1, vx: 0.05 },
      );
    });
    expect(controls().props.visible).toBe(false);
    expect(findClosedDragZone().props.pointerEvents).toBe('auto');

    // 3b. Full multi-frame pull-open gesture across separate React commits:
    await act(async () => {
      findClosedDragZone().props.onPanResponderGrant();
    });
    expect(findClosedDragZone()).toBe(closedDragZoneInitial);
    await act(async () => {
      findClosedDragZone().props.onPanResponderMove(
        {},
        { dx: 92, dy: 3, vx: 0.45 },
      );
    });
    expect(findClosedDragZone()).toBe(closedDragZoneInitial);
    await act(async () => {
      findClosedDragZone().props.onPanResponderRelease(
        {},
        { dx: 180, dy: 4, vx: 0.6 },
      );
    });
    expect(controls().props.visible).toBe(true);
    expect(findBackdropOverlayContainer()?.props.pointerEvents).toBe('auto');
    expect(findClosedDragZone().props.pointerEvents).toBe('none');

    // Open drawer displays Inbox mode with count badge '2' and matching 4px × 112px inner-right handle
    const inboxModeBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Drawer mode Inbox')!;
    expect(
      inboxModeBtn.findAllByType('Text' as any).map((t) => t.props.children),
    ).toEqual(['Inbox', '2']);

    // Default Inbox filter tab MUST be 'All' ([All, Attention, Running] order),
    // showing all 3 threads sorted with attention items first, and only filtering down when selected.
    const inboxTabs = tree.root
      .findAllByType('TouchableOpacity' as any)
      .filter(
        (node) =>
          typeof node.props.accessibilityLabel === 'string' &&
          node.props.accessibilityLabel.startsWith('Inbox tab '),
      );
    expect(inboxTabs.map((t) => t.props.accessibilityLabel)).toEqual([
      'Inbox tab All',
      'Inbox tab Needs Attention',
      'Inbox tab Running',
    ]);
    expect(inboxTabs[0].props.accessibilityState?.selected).toBe(true);
    expect(inboxTabs[1].props.accessibilityState?.selected).toBe(false);

    const visibleThreadLabelsInAll = tree.root
      .findAllByType('TouchableOpacity' as any)
      .filter(
        (node) =>
          typeof node.props.accessibilityLabel === 'string' &&
          node.props.accessibilityLabel.startsWith('Open thread '),
      )
      .map((node) => node.props.accessibilityLabel);
    expect(visibleThreadLabelsInAll).toEqual([
      'Open thread Deploy mobile release',
      'Open thread Evaluate benchmark metrics',
      'Open thread Refactor auth helper',
    ]);

    // Tapping 'Attention' filters down to only the 2 attention threads; tapping 'All' restores all 3
    await act(async () => {
      inboxTabs[1].props.onPress();
    });
    expect(
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .filter(
          (node) =>
            typeof node.props.accessibilityLabel === 'string' &&
            node.props.accessibilityLabel.startsWith('Open thread '),
        )
        .map((node) => node.props.accessibilityLabel),
    ).toEqual([
      'Open thread Deploy mobile release',
      'Open thread Evaluate benchmark metrics',
    ]);
    await act(async () => {
      inboxTabs[0].props.onPress();
    });

    const innerRightHandle = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) => node.props.accessibilityLabel === 'Close Antigravity drawer',
      )!;
    expect(innerRightHandle).toBeDefined();
    const innerHandleBar = innerRightHandle.findByType('View' as any);
    const flatBarStyle = Object.assign(
      {},
      ...(Array.isArray(innerHandleBar.props.style)
        ? innerHandleBar.props.style.filter(Boolean)
        : [innerHandleBar.props.style]),
    );
    expect(flatBarStyle.width).toBe(HANDLE_LINE_WIDTH);
    expect(flatBarStyle.height).toBe(HANDLE_LINE_HEIGHT);

    // Mark the unread thread as read
    const markReadBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel ===
          'Mark Evaluate benchmark metrics as read',
      )!;
    expect(markReadBtn).toBeDefined();

    mockWebViewInjectJavaScript.mockClear();
    await act(async () => {
      markReadBtn.props.onPress();
    });

    expect(
      mockWebViewInjectJavaScript.mock.calls.some(
        ([script]) =>
          typeof script === 'string' &&
          script.includes('markThreadRead') &&
          script.includes('unread-remote'),
      ),
    ).toBe(true);

    // Badge drops to 1 (`approval-local` still awaits command approval)
    expect(
      inboxModeBtn.findAllByType('Text' as any).map((t) => t.props.children),
    ).toEqual(['Inbox', '1']);

    // 4. Select `approval-local` on the same workstation ( note: WebView initially booted at `/`
    // and navigated via SPA `activeUrl` in the snapshot without `onNavigationStateChange`! ) ->
    // `RemoteWebView` syncs `activeUrl`, attempts fast iframe switch first, and falls back to
    // full URL navigation if the iframe reports `handled: false`, or stays in-place on `handled: true`.
    const mountsBeforeFastSwitch = mockWebViewMountCount;
    mockWebViewInjectJavaScript.mockClear();

    const findDrawerAnimatedPanel = () =>
      tree.root.findAll(
        (node) =>
          node.type === ('Animated.View' as any) &&
          typeof node.props.onPanResponderTerminate === 'function',
      )[0];
    const extractTranslateXValue = (panelNode: any): number => {
      const stylesList = Array.isArray(panelNode.props.style)
        ? panelNode.props.style.filter(Boolean)
        : [panelNode.props.style];
      const transformStyle = stylesList.find((s: any) => Array.isArray(s?.transform));
      return transformStyle.transform[0].translateX._value;
    };

    const drawerPanelBeforeClose = findDrawerAnimatedPanel();
    expect(drawerPanelBeforeClose).toBeDefined();
    expect(extractTranslateXValue(drawerPanelBeforeClose)).toBe(0);

    // Simulate an interrupted close animation (`{ finished: false }`, e.g. microtask detach or screenshot):
    // drawerPanel MUST stay permanently mounted AND immediately park off-screen (`<= -296`) with `pointerEvents="none"`.
    mockNextTimingInterrupted = true;
    const approvalCard = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel === 'Open thread Deploy mobile release',
      )!;
    await act(async () => {
      approvalCard.props.onPress();
    });

    const drawerPanelAfterClose = findDrawerAnimatedPanel();
    expect(drawerPanelAfterClose).toBe(drawerPanelBeforeClose);
    expect(controls().props.visible).toBe(false);
    expect(findBackdropOverlayContainer()?.props.pointerEvents).toBe('none');
    expect(findClosedDragZone().props.pointerEvents).toBe('auto');
    expect(extractTranslateXValue(drawerPanelAfterClose)).toBeLessThanOrEqual(
      -296,
    );

    // Screenshot / multi-touch cancelling a gesture while closed MUST NOT spring `translateX` back to 0:
    await act(async () => {
      drawerPanelAfterClose.props.onPanResponderTerminate();
    });
    expect(extractTranslateXValue(drawerPanelAfterClose)).toBeLessThanOrEqual(
      -296,
    );

    const fastSwitchCall = mockWebViewInjectJavaScript.mock.calls.find(
      ([script]) =>
        typeof script === 'string' && script.includes('fastNavigate'),
    );
    expect(fastSwitchCall).toBeDefined();
    const requestIdMatch = /"requestId":"([^"]+)"/.exec(fastSwitchCall![0]);
    expect(requestIdMatch).not.toBeNull();

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Factive-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_FAST_NAV_RESULT',
            requestId: requestIdMatch![1],
            handled: true,
            targetUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Fapproval-local',
          }),
        },
      });
    });
    expect(mockWebViewMountCount).toBe(mountsBeforeFastSwitch);

    // 4b. Verify fallback when same-workstation iframe is not ready (`handled: false`) ->
    // opens the thread cleanly via full WebView URL navigation.
    const reopenForFallback = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    await act(async () => {
      reopenForFallback.props.onPress();
    });

    // Also verify swipe-left capture on the open drawer panel claims horizontal swipes
    // while ignoring vertical ScrollView gestures.
    const openDrawerDragPanel = tree.root.findAll(
      (node) =>
        typeof node.props.onMoveShouldSetPanResponderCapture === 'function' &&
        node.props.onMoveShouldSetPanResponderCapture({}, { dx: -20, dy: 2 }) ===
          true,
    )[0];
    expect(openDrawerDragPanel).toBeDefined();
    expect(
      openDrawerDragPanel.props.onMoveShouldSetPanResponderCapture(
        {},
        { dx: -6, dy: 24 },
      ),
    ).toBe(false);

    mockWebViewInjectJavaScript.mockClear();
    const approvalCardFallback = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel === 'Open thread Deploy mobile release',
      )!;
    await act(async () => {
      approvalCardFallback.props.onPress();
    });
    const fallbackSwitchCall = mockWebViewInjectJavaScript.mock.calls.find(
      ([script]) =>
        typeof script === 'string' && script.includes('fastNavigate'),
    );
    expect(fallbackSwitchCall).toBeDefined();
    const fallbackReqId = /"requestId":"([^"]+)"/.exec(fallbackSwitchCall![0])![1];

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fapproval-local',
          data: JSON.stringify({
            type: 'AGY_INBOX_FAST_NAV_RESULT',
            requestId: fallbackReqId,
            handled: false,
            targetUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Fapproval-local',
          }),
        },
      });
    });
    expect(mockWebViewMountCount).toBe(mountsBeforeFastSwitch + 1);
    expect(webView().props.source.uri).toBe(
      'https://antigravity.google.com/r/workstation-1?p=c%2Fapproval-local',
    );

    // Unsolicited or replayed AGY_INBOX_FAST_NAV_RESULT messages must be ignored
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fapproval-local',
          data: JSON.stringify({
            type: 'AGY_INBOX_FAST_NAV_RESULT',
            requestId: 'unsolicited-request-id',
            handled: false,
            targetUrl: 'https://antigravity.google.com/r/spoofed-workstation',
          }),
        },
      });
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fapproval-local',
          data: JSON.stringify({
            type: 'AGY_INBOX_FAST_NAV_RESULT',
            requestId: requestIdMatch![1],
            handled: false,
            targetUrl: 'https://antigravity.google.com/r/spoofed-workstation',
          }),
        },
      });
    });
    expect(mockWebViewMountCount).toBe(mountsBeforeFastSwitch + 1);
    expect(webView().props.source.uri).not.toContain('spoofed-workstation');

    // 5. Reopen drawer, verify keyboard state while open (without duplicate JS bottom padding on Android), and verify Android hardware Back closes drawer before WebView history
    mockWebViewGoBack.mockClear();
    const reopenHandle = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    await act(async () => {
      reopenHandle.props.onPress();
    });
    expect(controls().props.visible).toBe(true);

    await act(async () => {
      for (const listener of mockKeyboardShowListeners) {
        listener({ endCoordinates: { height: 312 } });
      }
    });
    expect(controls().props.visible).toBe(true);
    expect(controls().props.isKeyboardVisible).toBe(true);
    expect(controls().props.keyboardBottomPadding).toBe(0);

    await act(async () => {
      for (const listener of mockKeyboardHideListeners) {
        listener();
      }
    });

    let backConsumedWhileOpen = false;
    await act(async () => {
      for (const listener of mockBackPressListeners) {
        backConsumedWhileOpen = listener() || backConsumedWhileOpen;
      }
    });
    expect(backConsumedWhileOpen).toBe(true);
    expect(controls().props.visible).toBe(false);
    expect(mockWebViewGoBack).not.toHaveBeenCalled();

    // 6. Reopen drawer, switch to 'All' tab, and select `unread-remote` on `workstation-2` -> navigates WebView across machines
    const reopenHandle2 = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    await act(async () => {
      reopenHandle2.props.onPress();
    });
    const allTab = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Inbox tab All')!;
    await act(async () => {
      allTab.props.onPress();
    });
    const crossMachineCard = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel ===
          'Open thread Evaluate benchmark metrics',
      )!;
    await act(async () => {
      crossMachineCard.props.onPress();
    });
    expect(webView().props.source.uri).toBe(
      'https://antigravity.google.com/r/workstation-2?p=c%2Funread-remote',
    );

    // 7. Sign Out wipes all Inbox state immediately
    await act(async () => {
      await controls().props.onSignOut();
    });
    expect(controls().props.attentionCount).toBe(0);
    expect(controls().props.snapshot.threads).toHaveLength(0);
  });

  it('syncs configurable Action Notifications (1 -> thread deep link, 2+ -> Inbox deep link), background unread alerts, and notification taps', async () => {
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'android';
    RNPlatform.Version = 34;

    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'notif-session', domain: '.google.com' },
    });
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Factive-local',
      false,
    );
    await act(async () => {
      controls().props.onChangeActionNotificationMode?.('all_attention');
    });

    const deliverSnapshot = async (
      approvalPresent: boolean,
      unreadRemotePresent: boolean,
      activeModifiedTime = '2026-11-04T14:50:00Z',
    ) => {
      const localSummaries: Record<string, any> = {
        'active-local': {
          summary: 'Open foreground thread',
          status: 'CASCADE_RUN_STATUS_IDLE',
          lastModifiedTime: activeModifiedTime,
          lastUserInputTime: '2026-11-04T14:00:00Z',
        },
      };
      if (approvalPresent) {
        localSummaries['approval-local'] = {
          summary: 'Approve production deploy',
          status: 'CASCADE_RUN_STATUS_RUNNING',
          waitingSteps: [
            { step: { runCommand: { commandLine: './deploy.sh' } } },
          ],
          lastModifiedTime: '2026-11-04T15:05:00Z',
        };
      }

      const remoteSummaries: Record<string, any> = {};
      if (unreadRemotePresent) {
        remoteSummaries['unread-remote'] = {
          summary: 'Benchmark summary ready',
          status: 'CASCADE_RUN_STATUS_IDLE',
          lastModifiedTime: '2026-11-04T15:02:00Z',
          lastUserInputTime: '2026-11-04T14:00:00Z',
        };
      }

      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: 'https://antigravity.google.com/r/workstation-1?p=c%2Factive-local',
            data: JSON.stringify({
              type: 'AGY_INBOX_SNAPSHOT',
              fetchedAtMs: 1_762_269_000_000,
              activeUrl:
                'https://antigravity.google.com/r/workstation-1?p=c%2Factive-local',
              activeInstanceUuid: 'workstation-1',
              activeCascadeId: 'active-local',
              instances: [
                {
                  uuid: 'workstation-1',
                  name: 'Primary Box',
                  status: 1,
                  trajectories: {
                    trajectorySummaries: localSummaries,
                  },
                },
                {
                  uuid: 'workstation-2',
                  name: 'Secondary Box',
                  status: 1,
                  trajectories: {
                    trajectorySummaries: remoteSummaries,
                  },
                },
              ],
            }),
          },
        });
      });
    };

    // 1. Single open action (`approval-local`) -> count = 1, deepLinkUrl points directly to that thread
    (syncNativeActionNotification as jest.Mock).mockClear();
    await deliverSnapshot(true, false);
    expect(syncNativeActionNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        count: 1,
        title: '1 action open • Primary Box',
        deepLinkUrl:
          'antigravity-remote://r/workstation-1?p=c%2Fapproval-local',
        shouldAlert: true,
      }),
    );

    // 2. Second open action arrives (`unread-remote`) -> updates to count = 2, deepLinkUrl points to `antigravity-remote://inbox`
    await deliverSnapshot(true, true);
    expect(syncNativeActionNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        count: 2,
        title: '2 actions open',
        deepLinkUrl: 'antigravity-remote://inbox',
        shouldAlert: true,
      }),
    );

    // 3. Tapping the multi-action notification (`antigravity-remote://inbox`) opens the Sidebar directly to Inbox
    expect(controls().props.visible).toBe(false);
    await act(async () => {
      for (const listener of mockLinkingListeners) {
        listener({ url: 'antigravity-remote://inbox' });
      }
    });
    expect(controls().props.visible).toBe(true);
    expect(controls().props.initialMode).toBe('inbox');

    // 4. Switch Settings -> Action Notifications -> 'Approvals' -> updates count silently (`shouldAlert: false`) to 1 (thread deep link),
    // and switching 'Off' clears the OS notification; turning back on while Keep-Alive is Off auto-pairs 30m Keep-Alive
    const settingsBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Drawer mode Settings')!;
    await act(async () => {
      settingsBtn.props.onPress();
    });

    const approvalsModeChip = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel === 'Action notifications Approvals',
      )!;
    await act(async () => {
      approvalsModeChip.props.onPress();
    });
    expect(syncNativeActionNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        count: 1,
        deepLinkUrl:
          'antigravity-remote://r/workstation-1?p=c%2Fapproval-local',
        shouldAlert: false,
      }),
    );

    const keepAliveOffChip = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Keep-alive Off')!;
    const notifOffChip = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) => node.props.accessibilityLabel === 'Action notifications Off',
      )!;
    (clearNativeActionNotification as jest.Mock).mockClear();
    await act(async () => {
      keepAliveOffChip.props.onPress();
      notifOffChip.props.onPress();
    });
    expect(controls().props.keepAliveMinutes).toBe(0);
    expect(controls().props.actionNotificationMode).toBe('off');
    expect(clearNativeActionNotification).toHaveBeenCalled();

    const allAttentionChip = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel ===
          'Action notifications All Attention',
      )!;
    await act(async () => {
      allAttentionChip.props.onPress();
    });
    expect(controls().props.actionNotificationMode).toBe('all_attention');
    // Enabling Action Notifications must NOT silently turn on Keep-Alive (opt-in only)
    expect(controls().props.keepAliveMinutes).toBe(0);

    // 5. Tapping a single-action thread notification (`antigravity-remote://r/workstation-2?p=c%2Funread-remote`)
    // closes the open Sidebar and navigates directly to that thread
    await act(async () => {
      for (const listener of mockLinkingListeners) {
        listener({
          url: 'antigravity-remote://r/workstation-2?p=c%2Funread-remote',
        });
      }
    });
    expect(controls().props.visible).toBe(false);
    expect(webView().props.source.uri).toBe(
      'https://antigravity.google.com/r/workstation-2?p=c%2Funread-remote',
    );

    // 6. Resolving all open actions clears the OS notification automatically
    (clearNativeActionNotification as jest.Mock).mockClear();
    await deliverSnapshot(false, false);
    expect(clearNativeActionNotification).toHaveBeenCalled();
  });

  it('enters blue FINISHED state and posts OS notification when an agent finishes while backgrounded or on Project Overview, immune to phone clock skew', async () => {
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'android';
    RNPlatform.Version = 34;

    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'finished-run-session', domain: '.google.com' },
    });
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Fagent-run-1',
      false,
    );
    await act(async () => {
      controls().props.onChangeActionNotificationMode?.('all_attention');
    });

    // Simulate workstation clock 5 minutes BEHIND phone `Date.now()`
    const workstationStartIso = new Date(Date.now() - 300_000).toISOString();
    const workstationFinishIso = new Date(Date.now() - 290_000).toISOString();
    const workstationSecondFinishIso = new Date(
      Date.now() - 250_000,
    ).toISOString();

    const deliverRunSnapshot = async (params: {
      isRunning: boolean;
      modifiedIso: string;
      activeCascadeId: string | null;
      activeUrl: string;
    }) => {
      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: params.activeUrl,
            data: JSON.stringify({
              type: 'AGY_INBOX_SNAPSHOT',
              fetchedAtMs: Date.now(),
              activeUrl: params.activeUrl,
              activeInstanceUuid: 'workstation-1',
              activeCascadeId: params.activeCascadeId,
              instances: [
                {
                  uuid: 'workstation-1',
                  name: 'Primary Box',
                  status: 1,
                  trajectories: {
                    trajectorySummaries: {
                      'agent-run-1': {
                        summary: 'Ship v1.3 feature',
                        status: params.isRunning
                          ? 'CASCADE_RUN_STATUS_RUNNING'
                          : 'CASCADE_RUN_STATUS_IDLE',
                        notFullyIdle: params.isRunning,
                        lastUserInputTime: workstationStartIso,
                        lastModifiedTime: params.modifiedIso,
                      },
                    },
                  },
                },
              ],
            }),
          },
        });
      });
    };

    // 1. Agent is working in the foreground -> green working state (`runningCount: 1`, `attentionCount: 0`), no notification
    (syncNativeActionNotification as jest.Mock).mockClear();
    await deliverRunSnapshot({
      isRunning: true,
      modifiedIso: workstationStartIso,
      activeCascadeId: 'agent-run-1',
      activeUrl:
        'https://antigravity.google.com/r/workstation-1?p=c%2Fagent-run-1',
    });
    expect(controls().props.runningCount).toBe(1);
    expect(controls().props.attentionCount).toBe(0);
    expect(controls().props.urgentAttentionCount).toBe(0);
    expect(syncNativeActionNotification).not.toHaveBeenCalled();

    // 2. User switches apps (`background`), then agent finishes -> enters BLUE state (`attentionCount: 1`, `urgentAttentionCount: 0`)
    // and fires OS notification even though phone `Date.now()` was 5 minutes ahead of workstation `lastModifiedTime`!
    await act(async () => {
      for (const listener of mockAppStateListeners) {
        listener('background');
      }
    });
    await deliverRunSnapshot({
      isRunning: false,
      modifiedIso: workstationFinishIso,
      activeCascadeId: 'agent-run-1',
      activeUrl:
        'https://antigravity.google.com/r/workstation-1?p=c%2Fagent-run-1',
    });
    expect(controls().props.attentionCount).toBe(1);
    expect(controls().props.urgentAttentionCount).toBe(0);
    expect(syncNativeActionNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        count: 1,
        title: '1 action open • Primary Box',
        body: 'Ship v1.3 feature — Agent finished — unread updates',
        deepLinkUrl:
          'antigravity-remote://r/workstation-1?p=c%2Fagent-run-1',
        shouldAlert: true,
      }),
    );

    // 3. Returning to foreground via Inbox (`antigravity-remote://inbox`) keeps the blue `FINISHED` card visible while Sidebar is open,
    // and closing the Sidebar onto `agent-run-1` clears both the blue state and the OS notification!
    await act(async () => {
      for (const listener of mockLinkingListeners) {
        listener({ url: 'antigravity-remote://inbox' });
      }
      for (const listener of mockAppStateListeners) {
        listener('active');
      }
    });
    expect(controls().props.visible).toBe(true);
    expect(controls().props.attentionCount).toBe(1);
    const finishedBadges = tree.root
      .findAllByType('Text' as any)
      .filter((node) => node.props.children === 'FINISHED');
    expect(finishedBadges.length).toBeGreaterThanOrEqual(1);

    (clearNativeActionNotification as jest.Mock).mockClear();
    await act(async () => {
      controls().props.onClose();
    });
    expect(controls().props.visible).toBe(false);
    expect(controls().props.attentionCount).toBe(0);
    expect(clearNativeActionNotification).toHaveBeenCalled();

    // 4. Now start a second run on `agent-run-1`, exit to Project Overview (`activeCascadeId: null`):
    // exiting to the empty overview auto-opens our Inbox drawer; closing it and letting the run finish
    // while app is active enters BLUE state (`attentionCount: 1`, `urgentAttentionCount: 0`) and notifies!
    (syncNativeActionNotification as jest.Mock).mockClear();
    await deliverRunSnapshot({
      isRunning: true,
      modifiedIso: workstationSecondFinishIso,
      activeCascadeId: 'agent-run-1',
      activeUrl:
        'https://antigravity.google.com/r/workstation-1?p=c%2Fagent-run-1',
    });
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_ACTIVE_ROUTE',
            activeUrl: 'https://antigravity.google.com/r/workstation-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: null,
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(true);
    await act(async () => {
      controls().props.onClose();
    });
    expect(controls().props.visible).toBe(false);
    await deliverRunSnapshot({
      isRunning: false,
      modifiedIso: workstationSecondFinishIso,
      activeCascadeId: null,
      activeUrl: 'https://antigravity.google.com/r/workstation-1',
    });
    expect(controls().props.attentionCount).toBe(1);
    expect(controls().props.urgentAttentionCount).toBe(0);
    expect(syncNativeActionNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        count: 1,
        title: '1 action open • Primary Box',
        deepLinkUrl:
          'antigravity-remote://r/workstation-1?p=c%2Fagent-run-1',
        shouldAlert: true,
      }),
    );
  });

  it('does not prematurely enter authenticated stage or prompt for POST_NOTIFICATIONS when Android only has non-auth cookies', async () => {
    const RN = require('react-native');
    const prevOS = RN.Platform.OS;
    RN.Platform.OS = 'android';
    try {
      mockSecureStoreData.set('agy_cookie_migration_v2_done', 'true');
      mockCookieStore.set('https://antigravity.google.com', {
        NID: {
          name: 'NID',
          value: 'non-auth-nid-cookie',
          domain: '.google.com',
          path: '/',
          secure: true,
        },
      });
      (configureNativeKeepAlive as jest.Mock).mockClear();
      mockPermissionsRequest.mockClear();

      let unauthTree!: ReactTestRenderer;
      await act(async () => {
        unauthTree = renderer.create(<App />);
      });

      // Stage must stay 'authenticating' (showing Sign-In banner) without requesting notification permissions or enabling Keep-Alive
      expect(mockPermissionsRequest).not.toHaveBeenCalled();
      expect(configureNativeKeepAlive).toHaveBeenLastCalledWith(
        false,
        0,
        false,
      );
      await act(async () => {
        unauthTree.unmount();
      });
    } finally {
      RN.Platform.OS = prevOS;
    }
  });

  it('supports compact 2-row sidebar header, workstation switcher menu, host settings bridge, on-demand search, single safe-area inset, and keyboard-aware bottom mode bar', async () => {
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'redesign-session', domain: '.google.com' },
    });
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
      false,
    );

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_270_000_000,
            activeUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: 'thread-alpha',
            instances: [
              { uuid: 'workstation-1', name: 'dev-server', status: 1 },
              { uuid: 'workstation-2', name: 'mac-studio', status: 1 },
            ],
            trajectories: undefined,
          }),
        },
      });
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_270_100_000,
            activeUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: 'thread-alpha',
            instances: [
              {
                uuid: 'workstation-1',
                name: 'dev-server',
                status: 1,
                trajectories: {
                  'thread-alpha': {
                    summary: 'Redesign sidebar header',
                    status: 1,
                    lastModifiedTime: '2026-11-05T10:00:00Z',
                  },
                  'thread-beta': {
                    summary: 'Optimize scraping pipeline',
                    status: 1,
                    lastModifiedTime: '2026-11-05T10:05:00Z',
                    lastUserInputTime: '2026-11-05T09:50:00Z',
                  },
                },
              },
              {
                uuid: 'workstation-2',
                name: 'mac-studio',
                status: 1,
                trajectories: {},
              },
            ],
          }),
        },
      });
    });

    const openDrawerHandle = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    await act(async () => {
      openDrawerHandle.props.onPress();
    });

    // 1. Drawer panel must NOT double-apply top/bottom safe-area insets inside App's SafeAreaView
    const drawerPanel = tree.root.findAll(
      (node) =>
        node.type === ('Animated.View' as any) &&
        typeof node.props.onPanResponderTerminate === 'function',
    )[0];
    const flatDrawerStyle = Object.assign(
      {},
      ...(Array.isArray(drawerPanel.props.style)
        ? drawerPanel.props.style.filter(Boolean)
        : [drawerPanel.props.style]),
    );
    expect(flatDrawerStyle.paddingTop).toBe(10);
    expect(flatDrawerStyle.paddingBottom).toBe(0);

    // 2. Thread search input is collapsed by default and expands on demand via `Toggle thread search`
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TextInput' as any) &&
          node.props.accessibilityLabel === 'Filter Inbox threads',
      ),
    ).toHaveLength(0);

    const searchToggleBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Toggle thread search')!;
    await act(async () => {
      searchToggleBtn.props.onPress();
    });

    const filterInput = tree.root
      .findAllByType('TextInput' as any)
      .find((node) => node.props.accessibilityLabel === 'Filter Inbox threads')!;
    expect(filterInput).toBeDefined();

    await act(async () => {
      filterInput.props.onChangeText('scraping');
    });
    expect(
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .filter(
          (n) =>
            typeof n.props.accessibilityLabel === 'string' &&
            n.props.accessibilityLabel.startsWith('Open thread '),
        )
        .map((n) => n.props.accessibilityLabel),
    ).toEqual(['Open thread Optimize scraping pipeline']);

    // Closing search clears query and collapses the search row
    const closeSearchBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Close thread search')!;
    await act(async () => {
      closeSearchBtn.props.onPress();
    });
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TextInput' as any) &&
          node.props.accessibilityLabel === 'Filter Inbox threads',
      ),
    ).toHaveLength(0);
    expect(
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .filter(
          (n) =>
            typeof n.props.accessibilityLabel === 'string' &&
            n.props.accessibilityLabel.startsWith('Open thread '),
        ),
    ).toHaveLength(2);

    // 3. Docked bottom mode bar hides while software keyboard is open and reappears on hide
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TouchableOpacity' as any) &&
          node.props.accessibilityLabel === 'Drawer mode Inbox',
      ),
    ).toHaveLength(1);
    await act(async () => {
      for (const listener of mockKeyboardShowListeners) {
        listener({ endCoordinates: { height: 300 } });
      }
    });
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TouchableOpacity' as any) &&
          node.props.accessibilityLabel === 'Drawer mode Inbox',
      ),
    ).toHaveLength(0);
    await act(async () => {
      for (const listener of mockKeyboardHideListeners) {
        listener();
      }
    });
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TouchableOpacity' as any) &&
          node.props.accessibilityLabel === 'Drawer mode Inbox',
      ),
    ).toHaveLength(1);

    // 4. Workstation selector menu switches machines, opens handoff input, and triggers host settings
    const selectWorkstationBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((node) => node.props.accessibilityLabel === 'Select workstation')!;
    expect(
      selectWorkstationBtn
        .findAllByType('Text' as any)
        .map((t) => t.props.children),
    ).toEqual(['dev-server']);

    await act(async () => {
      selectWorkstationBtn.props.onPress();
    });

    // 4a. `Connect link or machine ID` jumps to Settings with handoff input expanded
    const connectIdMenuBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel === 'Connect link or machine ID',
      )!;
    await act(async () => {
      connectIdMenuBtn.props.onPress();
    });
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TextInput' as any) &&
          node.props.accessibilityLabel === 'Machine link or ID',
      ),
    ).toHaveLength(1);

    // 4b. Open menu again and trigger `Open workstation host settings`:
    // - when bridge handles (`handled: true`), keeps current workstation page mounted
    // - when bridge cannot find host gear (`handled: false`), falls back to dashboard
    await act(async () => {
      selectWorkstationBtn.props.onPress();
    });
    mockWebViewInjectJavaScript.mockClear();
    const mountsBeforeHostSettings = mockWebViewMountCount;
    const hostSettingsBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (node) =>
          node.props.accessibilityLabel === 'Open workstation host settings',
      )!;
    await act(async () => {
      hostSettingsBtn.props.onPress();
    });
    expect(controls().props.visible).toBe(false);
    expect(
      mockWebViewInjectJavaScript.mock.calls.some(
        ([script]) =>
          typeof script === 'string' && script.includes('openHostSettings'),
      ),
    ).toBe(true);

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
          data: JSON.stringify({
            type: 'AGY_INBOX_HOST_SETTINGS_RESULT',
            handled: true,
          }),
        },
      });
    });
    expect(mockWebViewMountCount).toBe(mountsBeforeHostSettings);

    // Unsolicited `handled: false` afterwards must NOT navigate away
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
          data: JSON.stringify({
            type: 'AGY_INBOX_HOST_SETTINGS_RESULT',
            handled: false,
          }),
        },
      });
    });
    expect(mockWebViewMountCount).toBe(mountsBeforeHostSettings);

    // Reopen drawer -> trigger host settings -> `handled: false` falls back to All Machines dashboard
    const reopenBtn = tree.root.findAll(
      (node) =>
        node.type === ('TouchableOpacity' as any) &&
        node.props.accessibilityLabel === 'Open Antigravity drawer',
    )[0];
    await act(async () => {
      reopenBtn.props.onPress();
    });
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Select workstation')!
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find(
          (n) => n.props.accessibilityLabel === 'Open workstation host settings',
        )!
        .props.onPress();
    });
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
          data: JSON.stringify({
            type: 'AGY_INBOX_HOST_SETTINGS_RESULT',
            handled: false,
          }),
        },
      });
    });
    expect(webView().props.source.uri).toBe('https://antigravity.google.com/');

    // 4c. Switching directly to `mac-studio` from the workstation menu navigates to `/r/workstation-2`
    await act(async () => {
      tree.root
        .findAll(
          (node) =>
            node.type === ('TouchableOpacity' as any) &&
            node.props.accessibilityLabel === 'Open Antigravity drawer',
        )[0]
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Select workstation')!
        .props.onPress();
    });
    const switchStudioBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (n) =>
          n.props.accessibilityLabel === 'Switch to workstation mac-studio',
      )!;
    await act(async () => {
      switchStudioBtn.props.onPress();
    });
    // Switching workstation on phone keeps the drawer open without bouncing closed -> blank -> reopen
    expect(controls().props.visible).toBe(true);
    expect(webView().props.source.uri).toBe(
      'https://antigravity.google.com/r/workstation-2',
    );
  });

  it('keeps workstation pill accurate on non-workstation routes, dismisses popover before drawer on Android Back, resets search query on close, and preserves /u/<n> account prefixes with zero threads', async () => {
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'android';
    RNPlatform.Version = 34;
    await act(async () => {
      tree.unmount();
    });
    await act(async () => {
      tree = renderer.create(<App />);
    });
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'multi-account-session', domain: '.google.com' },
    });

    // 1. Start on All Machines Overview (`/`) with 1 connected workstation (`dev-server`):
    //    pill must say `All Machines` (NOT `dev-server`) and `dev-server` must NOT be marked selected.
    await navigate('https://antigravity.google.com/', false);
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_280_000_000,
            activeUrl: 'https://antigravity.google.com/',
            activeInstanceUuid: null,
            activeCascadeId: null,
            instances: [
              {
                uuid: 'workstation-1',
                name: 'dev-server',
                status: 1,
                trajectories: {
                  'thread-alpha': {
                    summary: 'Redesign sidebar header',
                    status: 1,
                    lastModifiedTime: '2026-11-05T10:00:00Z',
                  },
                  'thread-beta': {
                    summary: 'Optimize scraping pipeline',
                    status: 1,
                    lastModifiedTime: '2026-11-05T10:05:00Z',
                  },
                },
              },
            ],
          }),
        },
      });
    });

    const getOpenHandle = () =>
      tree.root.findAll(
        (node) =>
          node.type === ('TouchableOpacity' as any) &&
          node.props.accessibilityLabel === 'Open Antigravity drawer',
      )[0];
    const getPillLabels = () =>
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Select workstation')!
        .findAllByType('Text' as any)
        .map((t) => t.props.children);

    // Drawer is auto-open in Inbox after authenticating onto non-thread route `/u/1/`
    expect(controls().props.visible).toBe(true);
    expect(getPillLabels()).toEqual(['All Machines']);

    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Select workstation')!
        .props.onPress();
    });
    expect(
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find(
          (n) =>
            n.props.accessibilityLabel === 'Switch to workstation dev-server',
        )!.props.accessibilityState.selected,
    ).toBe(false);
    expect(
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find(
          (n) => n.props.accessibilityLabel === 'Open All Machines overview',
        )!.props.accessibilityState.selected,
    ).toBe(true);

    // 2. Cloud route (`/remote/c/...`) and unlisted `/r/other-box` must NOT falsely show `dev-server`
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/remote/c/cloud-123',
          data: JSON.stringify({
            type: 'AGY_INBOX_ACTIVE_ROUTE',
            activeUrl: 'https://antigravity.google.com/remote/c/cloud-123',
            activeInstanceUuid: '__cloud__',
            activeCascadeId: 'cloud-123',
          }),
        },
      });
    });
    expect(getPillLabels()).toEqual(['Cloud Agent']);

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/other-box',
          data: JSON.stringify({
            type: 'AGY_INBOX_ACTIVE_ROUTE',
            activeUrl: 'https://antigravity.google.com/r/other-box',
            activeInstanceUuid: 'other-box',
            activeCascadeId: null,
          }),
        },
      });
    });
    expect(getPillLabels()).toEqual(['other-box']);

    // 3. Expand thread search, enter a query, and keep workstation menu open:
    //    - 1st Android hardware Back dismisses the workstation menu (drawer stays open)
    //    - 2nd Android hardware Back closes the drawer AND clears the transient search query
    await act(async () => {
      let handled = false;
      for (const listener of mockBackPressListeners) {
        handled = listener() || handled;
      }
      expect(handled).toBe(true);
    });
    expect(controls().props.visible).toBe(true);
    expect(
      tree.root.findAll(
        (n) => n.props.accessibilityLabel === 'Dismiss workstation menu',
      ),
    ).toHaveLength(0);

    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Toggle thread search')!
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findAllByType('TextInput' as any)
        .find((n) => n.props.accessibilityLabel === 'Filter Inbox threads')!
        .props.onChangeText('scraping');
    });
    expect(
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .filter(
          (n) =>
            typeof n.props.accessibilityLabel === 'string' &&
            n.props.accessibilityLabel.startsWith('Open thread '),
        ),
    ).toHaveLength(1);

    await act(async () => {
      for (const listener of mockBackPressListeners) {
        listener();
      }
    });
    expect(controls().props.visible).toBe(false);

    // Reopening the drawer starts clean: search bar collapsed and all 2 threads unfiltered
    await act(async () => {
      getOpenHandle().props.onPress();
    });
    expect(
      tree.root.findAll(
        (node) =>
          node.type === ('TextInput' as any) &&
          node.props.accessibilityLabel === 'Filter Inbox threads',
      ),
    ).toHaveLength(0);
    expect(
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .filter(
          (n) =>
            typeof n.props.accessibilityLabel === 'string' &&
            n.props.accessibilityLabel.startsWith('Open thread '),
        ),
    ).toHaveLength(2);

    // 4. Multi-account `/u/2/` prefix is preserved across workstation switching, All Machines overview,
    //    and host-settings fallback even when `snapshot.threads` is empty (`0` threads)
    await navigate('https://antigravity.google.com/u/2/r/workstation-1', false);
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/u/2/r/workstation-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_281_000_000,
            activeUrl: 'https://antigravity.google.com/u/2/r/workstation-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: null,
            instances: [
              { uuid: 'workstation-1', name: 'dev-server', status: 1, trajectories: {} },
              { uuid: 'workstation-2', name: 'mac-studio', status: 1, trajectories: {} },
            ],
          }),
        },
      });
    });

    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Select workstation')!
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find(
          (n) =>
            n.props.accessibilityLabel === 'Switch to workstation mac-studio',
        )!
        .props.onPress();
    });
    expect(webView().props.source.uri).toBe(
      'https://antigravity.google.com/u/2/r/workstation-2',
    );
    // Drawer stays smoothly open on phone after switching workstation
    expect(controls().props.visible).toBe(true);

    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Select workstation')!
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find(
          (n) => n.props.accessibilityLabel === 'Open All Machines overview',
        )!
        .props.onPress();
    });
    expect(webView().props.source.uri).toBe(
      'https://antigravity.google.com/u/2/',
    );
    // Pill immediately updates to `All Machines` on explicit navigation before the next bridge snapshot
    expect(getPillLabels()).toEqual(['All Machines']);

    // Host settings fallback also preserves `/u/2/`
    await act(async () => {
      getOpenHandle().props.onPress();
    });
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Select workstation')!
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find(
          (n) => n.props.accessibilityLabel === 'Open workstation host settings',
        )!
        .props.onPress();
    });
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/u/2/',
          data: JSON.stringify({
            type: 'AGY_INBOX_HOST_SETTINGS_RESULT',
            handled: false,
          }),
        },
      });
    });
    expect(webView().props.source.uri).toBe(
      'https://antigravity.google.com/u/2/',
    );
  });

  it('shows subtle drawer guidance until first open, opens easily on a short swipe, and navigates projects & new chats in the Projects tab', async () => {
    expect(HANDLE_TOUCH_ZONE_HEIGHT).toBe(216);
    expect(CLOSED_HANDLE_TOUCH_WIDTH).toBe(44);

    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'projects-session', domain: '.google.com' },
    });
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Factive-thread',
      false,
    );

    // 1. Before first open, the subtle "Swipe" guidance pill is visible on the closed handle
    const findGuidancePills = () =>
      tree.root.findAll(
        (node) =>
          node.type === ('View' as any) &&
          node.props.testID === 'drawer-guidance-pill',
      );
    expect(findGuidancePills()).toHaveLength(1);
    expect(
      findGuidancePills()[0]
        .findAllByType('Text' as any)
        .map((t) => t.props.children),
    ).toEqual(['Swipe']);

    // 2. Deliver multi-project snapshot across 2 workstations
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Factive-thread',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_290_000_000,
            activeUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Factive-thread',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: 'active-thread',
            instances: [
              {
                uuid: 'workstation-1',
                name: 'Primary Laptop',
                status: 1,
                trajectories: {
                  'active-thread': {
                    summary: 'Build native Projects tab',
                    status: 1,
                    lastModifiedTime: '2026-11-04T16:10:00Z',
                    lastUserViewTime: '2026-11-04T16:11:00Z',
                    workspaces: [
                      {
                        workspaceFolderAbsoluteUri:
                          'file:///home/marcus/projects/antigravity-remote',
                      },
                    ],
                  },
                  'approval-thread': {
                    summary: 'Run production migration',
                    waitingSteps: [
                      {
                        step: {
                          runCommand: { commandLine: 'npm run db:migrate' },
                        },
                      },
                    ],
                    lastModifiedTime: '2026-11-04T16:20:00Z',
                    workspaces: [
                      {
                        workspaceFolderAbsoluteUri:
                          'file:///home/marcus/projects/api-gateway',
                      },
                    ],
                  },
                },
              },
              {
                uuid: 'workstation-2',
                name: 'Cloud GPU Box',
                status: 1,
                trajectories: {},
              },
            ],
          }),
        },
      });
    });

    // 3. Easier drawer gesture: a short 32px diagonal thumb pull-right opens the drawer and permanently dismisses guidance
    const findClosedDragZone = () =>
      tree.root.findAll(
        (node) =>
          node.type === ('View' as any) &&
          node.props.testID === 'closed-drawer-handle-zone',
      )[0];
    expect(
      findClosedDragZone().props.onMoveShouldSetPanResponderCapture(
        {},
        { dx: 7, dy: 9 },
      ),
    ).toBe(true);
    await act(async () => {
      findClosedDragZone().props.onPanResponderGrant();
    });
    await act(async () => {
      findClosedDragZone().props.onPanResponderMove(
        {},
        { dx: 32, dy: 20, vx: 0.08 },
      );
    });
    await act(async () => {
      findClosedDragZone().props.onPanResponderRelease(
        {},
        { dx: 32, dy: 20, vx: 0.08 },
      );
    });
    expect(controls().props.visible).toBe(true);
    expect(mockSecureStoreData.get('agy_drawer_guidance_seen_v1')).toBe('true');

    // Close drawer and verify the guidance pill stays permanently dismissed
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Close Antigravity drawer')!
        .props.onPress();
    });
    expect(controls().props.visible).toBe(false);
    expect(findGuidancePills()).toHaveLength(0);

    // 4. Open drawer and switch to the 2nd tab: Projects
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Open Antigravity drawer')!
        .props.onPress();
    });
    const projectsTabBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((n) => n.props.accessibilityLabel === 'Drawer mode Projects')!;
    expect(projectsTabBtn).toBeDefined();
    await act(async () => {
      projectsTabBtn.props.onPress();
    });

    const getProjectHeaders = () =>
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .filter(
          (n) =>
            typeof n.props.accessibilityLabel === 'string' &&
            n.props.accessibilityLabel.startsWith('Project '),
        );
    expect(getProjectHeaders().map((n) => n.props.accessibilityLabel)).toEqual([
      'Project antigravity-remote',
      'Project api-gateway',
      'Project Cloud GPU Box',
    ]);

    // Collapse all & Expand all
    const collapseAllBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((n) => n.props.accessibilityLabel === 'Collapse all projects')!;
    expect(collapseAllBtn).toBeDefined();
    await act(async () => {
      collapseAllBtn.props.onPress();
    });
    expect(
      tree.root.findAll(
        (n) =>
          n.type === ('TouchableOpacity' as any) &&
          typeof n.props.accessibilityLabel === 'string' &&
          n.props.accessibilityLabel.startsWith('Open project thread '),
      ),
    ).toHaveLength(0);

    const expandAllBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((n) => n.props.accessibilityLabel === 'Expand all projects')!;
    await act(async () => {
      expandAllBtn.props.onPress();
    });
    expect(
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .filter(
          (n) =>
            typeof n.props.accessibilityLabel === 'string' &&
            n.props.accessibilityLabel.startsWith('Open project thread '),
        )
        .map((n) => n.props.accessibilityLabel),
    ).toEqual([
      'Open project thread Build native Projects tab',
      'Open project thread Run production migration',
    ]);

    // Filter projects via search bar
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Toggle thread search')!
        .props.onPress();
    });
    const filterInput = tree.root.findAll(
      (n) =>
        n.type === ('TextInput' as any) &&
        n.props.accessibilityLabel === 'Filter Projects',
    )[0];
    await act(async () => {
      filterInput.props.onChangeText('api-gateway');
    });
    expect(getProjectHeaders().map((n) => n.props.accessibilityLabel)).toEqual([
      'Project api-gateway',
    ]);
    await act(async () => {
      filterInput.props.onChangeText('');
    });

    // 5. Start a new chat in `antigravity-remote` on the active workstation ->
    // injects `startProjectChat` and handles `AGY_INBOX_START_CHAT_RESULT` in-place without remounting
    const mountsBeforeStartChat = mockWebViewMountCount;
    mockWebViewInjectJavaScript.mockClear();
    const newChatBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find(
        (n) =>
          n.props.accessibilityLabel === 'New chat in antigravity-remote',
      )!;
    await act(async () => {
      newChatBtn.props.onPress();
    });
    expect(controls().props.visible).toBe(false);

    const startChatCall = mockWebViewInjectJavaScript.mock.calls.find(
      ([script]) =>
        typeof script === 'string' &&
        script.includes('window.__agyInboxBridge.startProjectChat('),
    );
    expect(startChatCall).toBeDefined();
    const requestIdMatch = (startChatCall![0] as string).match(
      /"requestId":"(start-chat-[^"]+)"/,
    );
    expect(requestIdMatch).not.toBeNull();
    const startRequestId = requestIdMatch![1];

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Factive-thread',
          data: JSON.stringify({
            type: 'AGY_INBOX_START_CHAT_RESULT',
            requestId: startRequestId,
            handled: true,
            cascadeId: 'fresh-cascade-1',
            targetUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Ffresh-cascade-1',
          }),
        },
      });
    });
    expect(mockWebViewMountCount).toBe(mountsBeforeStartChat);
    expect(controls().props.activeUrl).toBe(
      'https://antigravity.google.com/r/workstation-1?p=c%2Ffresh-cascade-1',
    );

    // 6. Starting a new chat on another workstation (`Cloud GPU Box`) also invokes `startProjectChat`
    // and navigates directly to the created cascade URL when `handled: false` is returned
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Open Antigravity drawer')!
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Drawer mode Projects')!
        .props.onPress();
    });
    mockWebViewInjectJavaScript.mockClear();
    await act(async () => {
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find(
          (n) => n.props.accessibilityLabel === 'New chat in Cloud GPU Box',
        )!
        .props.onPress();
    });
    const crossStartCall = mockWebViewInjectJavaScript.mock.calls.find(
      ([script]) =>
        typeof script === 'string' &&
        script.includes('window.__agyInboxBridge.startProjectChat('),
    );
    expect(crossStartCall).toBeDefined();
    const crossReqId = (crossStartCall![0] as string).match(
      /"requestId":"(start-chat-[^"]+)"/,
    )![1];
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Ffresh-cascade-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_START_CHAT_RESULT',
            requestId: crossReqId,
            handled: false,
            cascadeId: 'gpu-cascade-7',
            targetUrl:
              'https://antigravity.google.com/r/workstation-2?p=c%2Fgpu-cascade-7',
          }),
        },
      });
    });
    expect(webView().props.source.uri).toBe(
      'https://antigravity.google.com/r/workstation-2?p=c%2Fgpu-cascade-7',
    );
  });

  it('prevents duplicate keyboard bottom padding on Android while preserving visibility state and iOS drawer-aware insets', async () => {
    const RN = require('react-native');
    const prevOS = RN.Platform.OS;

    const findWebViewWrapperStyle = (targetTree: ReactTestRenderer) => {
      const wv = targetTree.root.findByType('WebView' as any);
      let cursor: any = wv.parent;
      while (cursor && cursor.type !== 'View') {
        cursor = cursor.parent;
      }
      return Array.isArray(cursor?.props?.style)
        ? Object.assign({}, ...cursor.props.style.filter(Boolean))
        : (cursor?.props?.style ?? {});
    };

    let iosTree!: ReactTestRenderer;
    let androidTree!: ReactTestRenderer;
    await act(async () => {
      tree.unmount();
    });
    try {
      // 1. iOS: WKWebView manages its own keyboard viewport without duplicate wrapper paddingBottom,
      // while LeftNavigationDrawer receives docked keyboardBottomPadding (ignoring floating iPad keyboards)
      RN.Platform.OS = 'ios';
      await act(async () => {
        iosTree = renderer.create(<App />);
      });
      const iosControls = () => iosTree.root.findByType(LeftNavigationDrawer);

      await act(async () => {
        for (const listener of mockKeyboardShowListeners) {
          listener({ endCoordinates: { height: 320, screenY: 524 } });
        }
      });
      expect(findWebViewWrapperStyle(iosTree).paddingBottom).toBeUndefined();
      expect(iosControls().props.isKeyboardVisible).toBe(true);
      expect(iosControls().props.keyboardBottomPadding).toBe(320);

      // Floating / undocked iPadOS keyboard (`screenY + height < windowHeight - 24`) does not add phantom bottom padding
      await act(async () => {
        for (const listener of mockKeyboardShowListeners) {
          listener({ endCoordinates: { height: 254, screenY: 320 } });
        }
      });
      expect(iosControls().props.isKeyboardVisible).toBe(true);
      expect(iosControls().props.keyboardBottomPadding).toBe(0);

      await act(async () => {
        for (const listener of mockKeyboardHideListeners) {
          listener();
        }
      });
      expect(iosControls().props.isKeyboardVisible).toBe(false);

      // Open drawer on iOS and focus drawer input -> drawer gets keyboardBottomPadding, WebView wrapper never spikes on close
      await act(async () => {
        iosTree.root
          .findAllByType('TouchableOpacity' as any)
          .find(
            (n) => n.props.accessibilityLabel === 'Open Antigravity drawer',
          )!
          .props.onPress();
      });
      mockWebViewInjectJavaScript.mockClear();
      await act(async () => {
        for (const listener of mockKeyboardShowListeners) {
          listener({ endCoordinates: { height: 300 } });
        }
      });
      expect(iosControls().props.visible).toBe(true);
      expect(iosControls().props.isKeyboardVisible).toBe(true);
      expect(iosControls().props.keyboardBottomPadding).toBe(300);
      expect(findWebViewWrapperStyle(iosTree).paddingBottom).toBeUndefined();
      expect(mockWebViewInjectJavaScript).not.toHaveBeenCalled();

      // Closing the drawer while keyboard is still closing never applies a transient paddingBottom spike to webViewWrapper
      await act(async () => {
        iosControls().props.onClose();
      });
      expect(iosControls().props.visible).toBe(false);
      expect(findWebViewWrapperStyle(iosTree).paddingBottom).toBeUndefined();

      await act(async () => {
        iosTree.unmount();
      });
      iosTree = undefined as any;

      // 2. Android: native MainActivity handles IME padding & consumption, so JS never double-pads WebView or drawer,
      // and Android 11+ animated IME Frame-1 `height: 0` events still mark keyboard as visible
      RN.Platform.OS = 'android';
      await act(async () => {
        androidTree = renderer.create(<App />);
      });
      const androidControls = () =>
        androidTree.root.findByType(LeftNavigationDrawer);

      // Frame-1 animated IME show event on Android 11+ where height is still 0
      await act(async () => {
        for (const listener of mockKeyboardShowListeners) {
          listener({ endCoordinates: { height: 0 } });
        }
      });
      expect(androidControls().props.isKeyboardVisible).toBe(true);
      expect(androidControls().props.keyboardBottomPadding).toBe(0);
      expect(
        findWebViewWrapperStyle(androidTree).paddingBottom,
      ).toBeUndefined();
      // Drawer handle MUST stay visible and interactive even while the Android software keyboard is displaying!
      const handleWhileKeyboardOpen = androidTree.root.findAll(
        (node) =>
          node.type === ('TouchableOpacity' as any) &&
          node.props.accessibilityLabel === 'Open Antigravity drawer',
      );
      expect(handleWhileKeyboardOpen).toHaveLength(1);

      // Full-height keyboardDidShow on Android also keeps JS padding at 0 (no double push-up)
      await act(async () => {
        for (const listener of mockKeyboardShowListeners) {
          listener({ endCoordinates: { height: 324 } });
        }
      });
      expect(androidControls().props.isKeyboardVisible).toBe(true);
      expect(androidControls().props.keyboardBottomPadding).toBe(0);
      expect(
        findWebViewWrapperStyle(androidTree).paddingBottom,
      ).toBeUndefined();

      // Tapping the handle while the software keyboard is up opens our drawer & dismisses the keyboard
      await act(async () => {
        handleWhileKeyboardOpen[0].props.onPress();
      });
      expect(androidControls().props.visible).toBe(true);

      // Close drawer again before testing backgrounding keyboard cleanup
      await act(async () => {
        androidControls().props.onClose();
      });

      // Backgrounding clears stuck keyboard visibility if OS dismisses IME while paused
      await act(async () => {
        for (const listener of mockAppStateListeners) {
          listener('background');
        }
      });
      expect(androidControls().props.isKeyboardVisible).toBe(false);
    } finally {
      if (iosTree) {
        await act(async () => iosTree.unmount());
      }
      if (androidTree) {
        await act(async () => androidTree.unmount());
      }
      RN.Platform.OS = prevOS;
    }
  });

  it('lists all server projects with nested Inbox-style cards, supports Add Project in sidebar, and enforces thread-or-Inbox open behavior', async () => {
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'full-projects-session', domain: '.google.com' },
    });
    // Start authenticated in a thread -> drawer stays closed!
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
      false,
    );
    expect(controls().props.visible).toBe(false);

    // Clicking Antigravity's hidden-sidebar Back-to-Home button posts AGY_INBOX_OPEN_DRAWER_REQUEST -> opens our Inbox drawer
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_OPEN_DRAWER_REQUEST',
            mode: 'inbox',
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(true);

    // Deliver snapshot containing BOTH an active project with an approval thread AND an inactive 0-thread server project
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_310_000_000,
            activeUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: 'thread-1',
            instances: [
              {
                uuid: 'workstation-1',
                name: 'Primary Laptop',
                status: 1,
                homeDirUri: 'file:///home/marcus',
                trajectories: {
                  'thread-1': {
                    summary: 'Ship Onyx redesign',
                    status: 3,
                    waitingSteps: [
                      {
                        type: 'CORTEX_STEP_TYPE_RUN_COMMAND',
                        runCommand: { commandLine: 'npm test' },
                      },
                    ],
                    lastModifiedTime: '2026-11-05T14:00:00Z',
                    lastUserViewTime: '2026-11-05T13:55:00Z',
                    trajectoryMetadata: { projectId: 'proj-1' },
                  },
                },
                projects: [
                  {
                    id: 'proj-1',
                    name: 'antigravity-remote',
                    archived: false,
                    updatedAt: '2026-11-05T14:00:00Z',
                    projectResources: {
                      resources: [
                        {
                          gitFolder: {
                            folderUri:
                              'file:///home/marcus/projects/antigravity-remote',
                          },
                        },
                      ],
                    },
                  },
                  {
                    id: 'proj-2',
                    name: 'dormant-service',
                    archived: false,
                    updatedAt: '2026-10-01T08:00:00Z',
                    projectResources: {
                      resources: [
                        {
                          folderUri:
                            'file:///home/marcus/projects/dormant-service',
                        },
                      ],
                    },
                  },
                ],
              },
            ],
          }),
        },
      });
    });

    // Switch to Projects tab -> BOTH projects (including 0-thread dormant-service) are listed,
    // and nested thread card displays Inbox-style NEEDS APPROVAL + OPEN badges!
    const projectsTab = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((n) => n.props.accessibilityLabel === 'Drawer mode Projects')!;
    await act(async () => {
      projectsTab.props.onPress();
    });

    const projectTexts = tree.root
      .findAllByType('Text' as any)
      .map((t) =>
        Array.isArray(t.props.children)
          ? t.props.children.join('')
          : String(t.props.children ?? ''),
      );
    expect(projectTexts).toContain('antigravity-remote');
    expect(projectTexts).toContain('dormant-service');
    expect(projectTexts).toContain('NEEDS APPROVAL');
    expect(projectTexts).toContain('OPEN');
    expect(projectTexts).toContain('Ship Onyx redesign');

    // Open Add Project panel -> requests directory listing -> returns folders -> submits new project
    mockWebViewInjectJavaScript.mockClear();
    const addProjectBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((n) => n.props.accessibilityLabel === 'Add new project')!;
    await act(async () => {
      addProjectBtn.props.onPress();
    });

    const listDirCall = mockWebViewInjectJavaScript.mock.calls
      .map(([script]) => String(script))
      .find((s) => s.includes('window.__agyInboxBridge.listDirectory('));
    expect(listDirCall).toBeDefined();
    const listReqId = listDirCall!.match(/"requestId":"([^"]+)"/)![1];

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_LIST_DIR_RESULT',
            requestId: listReqId,
            ok: true,
            currentUri: 'file:///home/marcus/projects',
            parentUri: 'file:///home/marcus',
            entries: [
              {
                name: 'new-api',
                uri: 'file:///home/marcus/projects/new-api',
              },
            ],
            error: null,
          }),
        },
      });
    });

    // Tap folder 'new-api' then confirm Add Project
    const folderBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((n) => n.props.accessibilityLabel === 'Open folder new-api')!;
    expect(folderBtn).toBeDefined();
    await act(async () => {
      folderBtn.props.onPress();
    });

    mockWebViewInjectJavaScript.mockClear();
    const confirmAddBtn = tree.root
      .findAllByType('TouchableOpacity' as any)
      .find((n) => n.props.accessibilityLabel === 'Confirm add project')!;
    await act(async () => {
      confirmAddBtn.props.onPress();
    });

    const createProjCall = mockWebViewInjectJavaScript.mock.calls
      .map(([script]) => String(script))
      .find((s) => s.includes('window.__agyInboxBridge.createProject('));
    expect(createProjCall).toBeDefined();
    expect(createProjCall).toContain('/home/marcus/projects/new-api');
    const createReqId = createProjCall!.match(/"requestId":"([^"]+)"/)![1];

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_CREATE_PROJECT_RESULT',
            requestId: createReqId,
            ok: true,
            projectId: 'proj-new-api',
            projectName: 'new-api',
            workspaceUri: 'file:///home/marcus/projects/new-api',
          }),
        },
      });
    });

    // Panel closes cleanly after creation
    expect(
      tree.root.findAll((n) => n.props.testID === 'add-project-panel'),
    ).toHaveLength(0);

    // Navigating to non-thread route, closing drawer, backgrounding & returning to foreground
    // automatically reopens the Inbox sidebar (Item 9)
    await navigate('https://antigravity.google.com/r/workstation-1', false);
    await act(async () => {
      controls().props.onClose();
    });
    expect(controls().props.visible).toBe(false);
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('background');
    });
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('active');
    });
    expect(controls().props.visible).toBe(true);
  });

  it('syncs the active project context to the thread header across thread switches, + New project chats, overview returns, and header Projects taps', async () => {
    mockCookieStore.set('https://antigravity.google.com', {
      SID: {
        name: 'SID',
        value: 'thread-header-project-session',
        domain: '.google.com',
      },
    });
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
      false,
    );

    const getThreadContextInjections = () =>
      mockWebViewInjectJavaScript.mock.calls
        .map(([script]) => String(script))
        .filter((s) => s.includes('setActiveThreadContext'))
        .map((s) => {
          const match = /var ctx = (.*);/.exec(s);
          return match ? JSON.parse(match[1]) : undefined;
        });

    mockWebViewInjectJavaScript.mockClear();

    // 1. Snapshot arrives -> syncs server project name ("Alpha Mobile") for active thread-alpha
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: 1_762_320_000_000,
            activeUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: 'thread-alpha',
            instances: [
              {
                uuid: 'workstation-1',
                name: 'Studio Mac',
                status: 1,
                projects: [
                  {
                    id: 'proj-alpha',
                    name: 'Alpha Mobile',
                    projectResources: {
                      resources: [
                        {
                          gitFolder: {
                            folderUri: 'file:///Users/dev/alpha-repo',
                          },
                        },
                      ],
                    },
                  },
                  {
                    id: 'proj-beta',
                    name: 'Beta API',
                    projectResources: {
                      resources: [
                        {
                          gitFolder: {
                            folderUri: 'file:///Users/dev/beta-api',
                          },
                        },
                      ],
                    },
                  },
                ],
                trajectories: {
                  'thread-alpha': {
                    summary: 'Polish header UI',
                    trajectoryMetadata: { projectId: 'proj-alpha' },
                    workspaces: [
                      {
                        workspaceFolderAbsoluteUri:
                          'file:///Users/dev/alpha-repo',
                      },
                    ],
                  },
                  'thread-beta': {
                    summary: 'Optimize SQL query',
                    trajectoryMetadata: { projectId: 'proj-beta' },
                    workspaces: [
                      {
                        workspaceFolderAbsoluteUri:
                          'file:///Users/dev/beta-api',
                      },
                    ],
                  },
                },
              },
            ],
          }),
        },
      });
    });

    expect(getThreadContextInjections()).toContainEqual({
      instanceUuid: 'workstation-1',
      cascadeId: 'thread-alpha',
      projectId: 'proj-alpha',
      projectName: 'Alpha Mobile',
      instanceName: 'Studio Mac',
    });

    // 2. Tapping the project label in the thread header opens our native drawer directly onto Projects
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-alpha',
          data: JSON.stringify({
            type: 'AGY_INBOX_OPEN_DRAWER_REQUEST',
            mode: 'projects',
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(true);
    expect(controls().props.initialMode).toBe('projects');

    // 3. Selecting thread-beta immediately updates the header project context to "Beta API"
    mockWebViewInjectJavaScript.mockClear();
    const betaThread = controls().props.snapshot.threads.find(
      (t: any) => t.cascadeId === 'thread-beta',
    )!;
    await act(async () => {
      controls().props.onSelectThread(betaThread);
    });
    expect(getThreadContextInjections()).toContainEqual({
      instanceUuid: 'workstation-1',
      cascadeId: 'thread-beta',
      projectId: 'proj-beta',
      projectName: 'Beta API',
      instanceName: 'Studio Mac',
    });

    // 4. Starting a + New chat in Alpha Mobile preserves "Alpha Mobile" in header as soon as cascadeId is created
    mockWebViewInjectJavaScript.mockClear();
    await act(async () => {
      controls().props.onStartProjectThread!({
        id: 'workstation-1:project:proj-alpha',
        projectId: 'proj-alpha',
        name: 'Alpha Mobile',
        workspaceName: 'alpha-repo',
        workspaceUri: 'file:///Users/dev/alpha-repo',
        instanceUuid: 'workstation-1',
        instanceName: 'Studio Mac',
        source: 'remote-control',
        threads: [],
        latestModifiedAtMs: 0,
        attentionCount: 0,
        urgentCount: 0,
        runningCount: 0,
        hasActiveThread: false,
        newChatUrl: 'https://antigravity.google.com/r/workstation-1',
      });
    });
    const startChatCall = mockWebViewInjectJavaScript.mock.calls
      .map(([script]) => String(script))
      .find((s) => s.includes('window.__agyInboxBridge.startProjectChat('));
    expect(startChatCall).toBeDefined();
    const startReqId = startChatCall!.match(/"requestId":"([^"]+)"/)![1];

    mockWebViewInjectJavaScript.mockClear();
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_START_CHAT_RESULT',
            requestId: startReqId,
            handled: true,
            cascadeId: 'thread-brand-new',
            targetUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-brand-new',
          }),
        },
      });
    });
    expect(getThreadContextInjections()).toContainEqual({
      instanceUuid: 'workstation-1',
      cascadeId: 'thread-brand-new',
      projectId: 'proj-alpha',
      projectName: 'Alpha Mobile',
      instanceName: 'Studio Mac',
    });

    // 5. Navigating away from a thread to workstation overview clears the thread project context (null)
    mockWebViewInjectJavaScript.mockClear();
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_ACTIVE_ROUTE',
            activeUrl: 'https://antigravity.google.com/r/workstation-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: null,
          }),
        },
      });
    });
    expect(getThreadContextInjections()).toContain(null);
  });

  it('does not post a completion notification when the agent turn is idle while a non-daemon background task is still running, and notifies only after background work finishes', async () => {
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'android';
    RNPlatform.Version = 34;

    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'bg-task-session', domain: '.google.com' },
    });
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Fbg-thread-1',
      false,
    );
    await act(async () => {
      controls().props.onChangeActionNotificationMode?.('all_attention');
    });

    const startIso = new Date(Date.now() - 120_000).toISOString();
    const midIso = new Date(Date.now() - 60_000).toISOString();
    const doneIso = new Date(Date.now() - 10_000).toISOString();

    const sendSnapshot = async (params: {
      status: string;
      notFullyIdle: boolean;
      summaryBgCount: number;
      backgroundTasks: Array<{
        conversationId: string;
        task: { taskId: string; toolSummary: string; isDaemon: boolean };
      }>;
      modifiedIso: string;
    }) => {
      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fbg-thread-1',
            data: JSON.stringify({
              type: 'AGY_INBOX_SNAPSHOT',
              fetchedAtMs: Date.now(),
              activeUrl:
                'https://antigravity.google.com/r/workstation-1?p=c%2Fbg-thread-1',
              activeInstanceUuid: 'workstation-1',
              activeCascadeId: 'bg-thread-1',
              instances: [
                {
                  uuid: 'workstation-1',
                  name: 'Primary Box',
                  status: 1,
                  backgroundTasks: params.backgroundTasks,
                  trajectories: {
                    trajectorySummaries: {
                      'bg-thread-1': {
                        summary: 'Build and verify release',
                        status: params.status,
                        notFullyIdle: params.notFullyIdle,
                        backgroundTaskCount: params.summaryBgCount,
                        lastUserInputTime: startIso,
                        lastModifiedTime: params.modifiedIso,
                      },
                    },
                  },
                },
              ],
            }),
          },
        });
      });
    };

    // 1. Agent is actively running with a background task, then user switches apps
    (syncNativeActionNotification as jest.Mock).mockClear();
    await sendSnapshot({
      status: 'CASCADE_RUN_STATUS_RUNNING',
      notFullyIdle: true,
      summaryBgCount: 1,
      backgroundTasks: [
        {
          conversationId: 'bg-thread-1',
          task: {
            taskId: 'task-build',
            toolSummary: 'Compile Android bundle',
            isDaemon: false,
          },
        },
      ],
      modifiedIso: startIso,
    });
    await act(async () => {
      for (const listener of mockAppStateListeners) {
        listener('background');
      }
    });
    expect(controls().props.runningCount).toBe(1);
    expect(controls().props.attentionCount).toBe(0);
    expect(syncNativeActionNotification).not.toHaveBeenCalled();

    // 2. Agent finishes its turn (`CASCADE_RUN_STATUS_IDLE`, `notFullyIdle: false`) while the non-daemon task is STILL running ->
    //    MUST stay in running state (`runningCount: 1`, `attentionCount: 0`) and MUST NOT fire a completion notification!
    await sendSnapshot({
      status: 'CASCADE_RUN_STATUS_IDLE',
      notFullyIdle: false,
      summaryBgCount: 1,
      backgroundTasks: [
        {
          conversationId: 'bg-thread-1',
          task: {
            taskId: 'task-build',
            toolSummary: 'Compile Android bundle',
            isDaemon: false,
          },
        },
      ],
      modifiedIso: midIso,
    });
    expect(controls().props.runningCount).toBe(1);
    expect(controls().props.attentionCount).toBe(0);
    expect(syncNativeActionNotification).not.toHaveBeenCalled();
    expect(controls().props.snapshot.threads[0]).toMatchObject({
      cascadeId: 'bg-thread-1',
      attentionKind: 'running',
      attentionReason: 'Background task: Compile Android bundle',
      backgroundTaskCount: 1,
    });

    // 3. Background task completes and agent finishes -> NOW enters blue FINISHED state and fires OS notification!
    await sendSnapshot({
      status: 'CASCADE_RUN_STATUS_IDLE',
      notFullyIdle: false,
      summaryBgCount: 0,
      backgroundTasks: [],
      modifiedIso: doneIso,
    });
    expect(controls().props.runningCount).toBe(0);
    expect(controls().props.attentionCount).toBe(1);
    expect(syncNativeActionNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        count: 1,
        title: '1 action open • Primary Box',
        body: 'Build and verify release — Agent finished — unread updates',
        deepLinkUrl: 'antigravity-remote://r/workstation-1?p=c%2Fbg-thread-1',
        shouldAlert: true,
      }),
    );
  });

  describe('Tablet default-open docked sidebar', () => {
    afterEach(() => {
      mockWindowDimensions = { width: 390, height: 844 };
    });

    it('detects tablet viewports while excluding phones in both portrait and landscape', () => {
      expect(isTabletViewport(390, 844)).toBe(false);
      expect(isTabletViewport(844, 390)).toBe(false);
      expect(isTabletViewport(932, 430)).toBe(false);
      expect(isTabletViewport(600, 960)).toBe(true);
      expect(isTabletViewport(744, 1133)).toBe(true);
      expect(isTabletViewport(768, 1024)).toBe(true);
      expect(isTabletViewport(1024, 768)).toBe(true);
      expect(isTabletViewport(1280, 800)).toBe(true);
      expect(computeDrawerWidth(390, false)).toBe(335);
      expect(computeDrawerWidth(768, true)).toBe(288);
      expect(computeDrawerWidth(1024, true)).toBe(344);
    });

    it('opens the sidebar docked side-by-side by default on tablet even when launching directly into a thread, keeps it open on thread switches, and allows manual collapse/reopen', async () => {
      mockWindowDimensions = { width: 1024, height: 768 };

      // Pre-populate authenticated session + saved active thread URL
      mockCookieStore.set('https://antigravity.google.com', {
        SID: { name: 'SID', value: 'tablet-sid', domain: '.google.com' },
      });
      await backupCookiesFromWebView();
      await saveLastActiveUrl(
        'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
      );
      mockCookieStore.clear();

      let tree!: ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<App />);
      });

      const controls = () => tree.root.findByType(LeftNavigationDrawer);
      const webView = () => tree.root.findByType('WebView' as any);
      const webViewWrapper = () =>
        tree.root.find((n) => n.props.testID === 'webview-wrapper');

      // 1. Sidebar opens by default in docked split-view even though launch URL is a specific thread
      expect(controls().props.visible).toBe(true);
      expect(controls().props.docked).toBe(true);

      // WebView wrapper reserves exact docked sidebar width side-by-side
      const expectedWidth = computeDrawerWidth(1024, true);
      const wrapperStyles = Array.isArray(webViewWrapper().props.style)
        ? webViewWrapper().props.style
        : [webViewWrapper().props.style];
      expect(wrapperStyles).toEqual(
        expect.arrayContaining([{ marginLeft: expectedWidth }]),
      );

      // No dimming backdrop or swipe guidance pill in docked tablet mode; overlay lets touches pass to WebView
      expect(
        tree.root.findAll(
          (n) => n.props.accessibilityLabel === 'Close drawer backdrop',
        ),
      ).toHaveLength(0);
      expect(
        tree.root.findAll((n) => n.props.testID === 'drawer-guidance-pill'),
      ).toHaveLength(0);
      const dockedOverlay = tree.root.find(
        (n) => n.props.testID === 'docked-drawer-overlay',
      );
      expect(dockedOverlay.props.pointerEvents).toBe('box-none');

      // 2. Active thread viewed next to docked tablet sidebar is NOT flagged unread
      const nowIso = new Date(Date.now() - 5_000).toISOString();
      const earlierIso = new Date(Date.now() - 60_000).toISOString();
      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
            data: JSON.stringify({
              type: 'AGY_INBOX_SNAPSHOT',
              fetchedAtMs: Date.now(),
              activeUrl:
                'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
              activeInstanceUuid: 'workstation-1',
              activeCascadeId: 'thread-1',
              instances: [
                {
                  uuid: 'workstation-1',
                  name: 'Primary Box',
                  status: 1,
                  trajectories: {
                    trajectorySummaries: {
                      'thread-1': {
                        summary: 'Current Tablet Thread',
                        status: 'CASCADE_RUN_STATUS_IDLE',
                        lastUserInputTime: earlierIso,
                        lastModifiedTime: nowIso,
                      },
                      'thread-2': {
                        summary: 'Second Unread Thread',
                        status: 'CASCADE_RUN_STATUS_IDLE',
                        lastUserInputTime: earlierIso,
                        lastModifiedTime: nowIso,
                      },
                    },
                  },
                },
              ],
            }),
          },
        });
      });

      const thread1 = controls().props.snapshot.threads.find(
        (t: any) => t.cascadeId === 'thread-1',
      );
      const thread2 = controls().props.snapshot.threads.find(
        (t: any) => t.cascadeId === 'thread-2',
      );
      expect(thread1?.attentionKind).toBe('idle');
      expect(thread2?.attentionKind).toBe('unread');

      // 3. Selecting another thread keeps the docked tablet sidebar open!
      const openThread2Btn = tree.root.find(
        (n) =>
          n.props.accessibilityLabel === 'Open thread Second Unread Thread',
      );
      await act(async () => {
        openThread2Btn.props.onPress();
      });
      expect(controls().props.visible).toBe(true);
      expect(controls().props.docked).toBe(true);

      // 4. User can collapse the docked sidebar via the close handle, expanding WebView to full width
      const closeHandle = tree.root.find(
        (n) => n.props.accessibilityLabel === 'Close Antigravity drawer',
      );
      await act(async () => {
        closeHandle.props.onPress();
      });
      expect(controls().props.visible).toBe(false);
      const collapsedStyles = Array.isArray(webViewWrapper().props.style)
        ? webViewWrapper().props.style
        : [webViewWrapper().props.style];
      expect(collapsedStyles).not.toEqual(
        expect.arrayContaining([{ marginLeft: expectedWidth }]),
      );

      // 5. Tapping the closed left handle reopens the docked sidebar side-by-side
      const openHandle = tree.root.find(
        (n) => n.props.accessibilityLabel === 'Open Antigravity drawer',
      );
      await act(async () => {
        openHandle.props.onPress();
      });
      expect(controls().props.visible).toBe(true);
      const reopenedStyles = Array.isArray(webViewWrapper().props.style)
        ? webViewWrapper().props.style
        : [webViewWrapper().props.style];
      expect(reopenedStyles).toEqual(
        expect.arrayContaining([{ marginLeft: expectedWidth }]),
      );

      await act(async () => {
        tree.unmount();
      });
    });

    it('keeps sidebar closed during first-time tablet sign-in and auto-opens once authenticated', async () => {
      mockWindowDimensions = { width: 820, height: 1180 };

      let tree!: ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<App />);
      });

      const controls = () => tree.root.findByType(LeftNavigationDrawer);
      const webView = () => tree.root.findByType('WebView' as any);

      // Closed during Google Sign-In so OAuth flow has full viewport
      expect(controls().props.stage).toBe('authenticating');
      expect(controls().props.docked).toBe(true);
      expect(controls().props.visible).toBe(false);

      // Complete sign-in directly onto a thread route -> sidebar auto-opens on tablet!
      mockCookieStore.set('https://antigravity.google.com', {
        SID: { name: 'SID', value: 'fresh-tablet-sid', domain: '.google.com' },
      });
      await act(async () => {
        webView().props.onNavigationStateChange({
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-after-login',
          loading: false,
          canGoBack: false,
        });
      });

      expect(controls().props.stage).toBe('authenticated');
      expect(controls().props.visible).toBe(true);

      await act(async () => {
        tree.unmount();
      });
    });

    it('keeps landscape phones in closed-by-default overlay mode rather than tablet split-view', async () => {
      mockWindowDimensions = { width: 844, height: 390 };

      mockCookieStore.set('https://antigravity.google.com', {
        SID: { name: 'SID', value: 'phone-land-sid', domain: '.google.com' },
      });
      await backupCookiesFromWebView();
      await saveLastActiveUrl(
        'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
      );
      mockCookieStore.clear();

      let tree!: ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<App />);
      });

      const controls = () => tree.root.findByType(LeftNavigationDrawer);
      expect(controls().props.docked).toBe(false);
      expect(controls().props.visible).toBe(false);

      await act(async () => {
        tree.unmount();
      });
    });

    it('renders resolved project eyebrow on sidebar Inbox cards (mirroring thread header), supports project search, and mirrors it in OS notifications', async () => {
      mockWindowDimensions = { width: 1024, height: 768 };

      mockCookieStore.set('https://antigravity.google.com', {
        SID: { name: 'SID', value: 'proj-card-sid', domain: '.google.com' },
      });
      await backupCookiesFromWebView();
      await saveLastActiveUrl('https://antigravity.google.com/r/workstation-1');
      mockSecureStoreData.set('agy_action_notifications_v1', 'all_attention');
      mockCookieStore.clear();

      let tree!: ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<App />);
      });

      const webView = () => tree.root.findByType('WebView' as any);
      const controls = () => tree.root.findByType(LeftNavigationDrawer);

      (syncNativeActionNotification as jest.Mock).mockClear();
      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: 'https://antigravity.google.com/r/workstation-1',
            data: JSON.stringify({
              type: 'AGY_INBOX_SNAPSHOT',
              fetchedAtMs: Date.now(),
              activeUrl: 'https://antigravity.google.com/r/workstation-1',
              activeInstanceUuid: 'workstation-1',
              activeCascadeId: null,
              instances: [
                {
                  uuid: 'workstation-1',
                  name: 'Primary Box',
                  status: 1,
                  projects: [
                    {
                      id: 'proj-agy',
                      name: 'Antigravity Remote',
                      projectResources: {
                        resources: [
                          {
                            folderUri:
                              'file:///home/marcus/projects/antigravity-remote',
                          },
                        ],
                      },
                    },
                  ],
                  trajectories: {
                    trajectorySummaries: {
                      'thread-proj-1': {
                        summary: 'Polish notification cards',
                        status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER',
                        waitingSteps: [
                          {
                            step: {
                              runCommand: { commandLine: 'npm run typecheck' },
                            },
                          },
                        ],
                        trajectoryMetadata: { projectId: 'proj-agy' },
                        lastModifiedTime: new Date().toISOString(),
                      },
                      'thread-standalone': {
                        summary: 'Quick scratchpad note',
                        status: 'CASCADE_RUN_STATUS_IDLE',
                        lastModifiedTime: new Date(
                          Date.now() - 10_000,
                        ).toISOString(),
                      },
                    },
                  },
                },
              ],
            }),
          },
        });
      });

      // 1. Inbox card renders dedicated folder + project eyebrow above thread title (only for threads with a project)
      const projectRows = tree.root
        .findAllByType('View' as any)
        .filter((n) => n.props.testID === 'inbox-card-project-row');
      expect(projectRows).toHaveLength(1);
      const eyebrowTexts = projectRows[0]
        .findAllByType('Text' as any)
        .map((n) => n.props.children);
      expect(eyebrowTexts).toContain('Antigravity Remote');

      // 2. Notification payload mirrors resolved projectName & instanceName
      expect(syncNativeActionNotification).toHaveBeenLastCalledWith(
        expect.objectContaining({
          count: 1,
          expandedBody:
            '🟠 NEEDS APPROVAL · Primary Box\n📁 Antigravity Remote\nPolish notification cards — Approve command: npm run typecheck',
          items: [
            expect.objectContaining({
              id: 'workstation-1:thread-proj-1',
              projectName: 'Antigravity Remote',
              instanceName: 'Primary Box',
              subtitle: 'Primary Box • Antigravity Remote',
            }),
          ],
        }),
      );

      // 3. Searching by server project name in Inbox filters to matching threads
      const searchToggle = tree.root.find(
        (n) => n.props.accessibilityLabel === 'Toggle thread search',
      );
      await act(async () => {
        searchToggle.props.onPress();
      });
      const searchInput = tree.root.find(
        (n) => n.props.accessibilityLabel === 'Filter Inbox threads',
      );
      await act(async () => {
        searchInput.props.onChangeText('Antigravity Remote');
      });
      expect(
        tree.root
          .findAllByType('TouchableOpacity' as any)
          .filter(
            (n) =>
              n.props.accessibilityLabel ===
              'Open thread Polish notification cards',
          ),
      ).toHaveLength(1);
      expect(
        tree.root
          .findAllByType('TouchableOpacity' as any)
          .filter(
            (n) =>
              n.props.accessibilityLabel === 'Open thread Quick scratchpad note',
          ),
      ).toHaveLength(0);

      // 4. Switching to Projects tab omits redundant per-card project eyebrows (since threads sit inside Project groups)
      const projectsModeBtn = tree.root.find(
        (n) => n.props.accessibilityLabel === 'Drawer mode Projects',
      );
      await act(async () => {
        projectsModeBtn.props.onPress();
      });
      expect(
        tree.root
          .findAllByType('View' as any)
          .filter((n) => n.props.testID === 'inbox-card-project-row'),
      ).toHaveLength(0);
      expect(controls().props.snapshot.threads[0].projectName).toBe(
        'Antigravity Remote',
      );

      await act(async () => {
        tree.unmount();
      });
    });

    it('switches docked tablet sidebar mode on header tap, keeps docked open on reload, mutes foreground heads-up alerts while visible, and auto-closes on fold for iframe-navigated threads', async () => {
      mockWindowDimensions = { width: 1024, height: 768 };

      mockCookieStore.set('https://antigravity.google.com', {
        SID: { name: 'SID', value: 'tablet-edge-sid', domain: '.google.com' },
      });
      await backupCookiesFromWebView();
      await saveLastActiveUrl('https://antigravity.google.com/r/workstation-1');
      mockSecureStoreData.set('agy_action_notifications_v1', 'all_attention');
      mockCookieStore.clear();

      let tree!: ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<App />);
      });

      const webView = () => tree.root.findByType('WebView' as any);
      const controls = () => tree.root.findByType(LeftNavigationDrawer);
      expect(controls().props.visible).toBe(true);
      expect(controls().props.docked).toBe(true);

      // 1. Tapping the thread header project button while docked sidebar is ALREADY open switches mode to Projects
      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: 'https://antigravity.google.com/r/workstation-1',
            data: JSON.stringify({
              type: 'AGY_INBOX_OPEN_DRAWER_REQUEST',
              mode: 'projects',
            }),
          },
        });
      });
      expect(
        tree.root.find(
          (n) => n.props.accessibilityLabel === 'Drawer mode Projects',
        ).props.accessibilityState?.selected,
      ).toBe(true);

      // Sending mode: 'inbox' switches docked sidebar right back to Inbox
      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: 'https://antigravity.google.com/r/workstation-1',
            data: JSON.stringify({
              type: 'AGY_INBOX_OPEN_DRAWER_REQUEST',
              mode: 'inbox',
            }),
          },
        });
      });
      expect(
        tree.root.find(
          (n) => n.props.accessibilityLabel === 'Drawer mode Inbox',
        ).props.accessibilityState?.selected,
      ).toBe(true);

      // 2. Foreground attention snapshot while docked sidebar is visible updates tray silently (shouldAlert: false)
      (syncNativeActionNotification as jest.Mock).mockClear();
      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: 'https://antigravity.google.com/r/workstation-1',
            data: JSON.stringify({
              type: 'AGY_INBOX_SNAPSHOT',
              fetchedAtMs: Date.now(),
              activeUrl: 'https://antigravity.google.com/r/workstation-1',
              activeInstanceUuid: 'workstation-1',
              activeCascadeId: null,
              instances: [
                {
                  uuid: 'workstation-1',
                  name: 'Primary Box',
                  status: 1,
                  trajectories: {
                    trajectorySummaries: {
                      'thread-bg-alert': {
                        summary: 'Pending approval',
                        status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER',
                        waitingSteps: [
                          { step: { runCommand: { commandLine: 'npm test' } } },
                        ],
                        lastModifiedTime: new Date().toISOString(),
                      },
                    },
                  },
                },
              ],
            }),
          },
        });
      });
      expect(syncNativeActionNotification).toHaveBeenLastCalledWith(
        expect.objectContaining({
          count: 1,
          shouldAlert: false,
        }),
      );

      // 3. Reloading current page from Settings keeps docked tablet sidebar open
      const settingsModeBtn = tree.root.find(
        (n) => n.props.accessibilityLabel === 'Drawer mode Settings',
      );
      await act(async () => {
        settingsModeBtn.props.onPress();
      });
      const reloadBtn = tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((n) => n.props.accessibilityLabel === 'Reload current page')!;
      mockWebViewReload.mockClear();
      await act(async () => {
        reloadBtn.props.onPress();
      });
      expect(mockWebViewReload).toHaveBeenCalledTimes(1);
      expect(controls().props.visible).toBe(true);

      // 4. Iframe-navigated thread (no `?p=c%2F` on host URL) auto-closes drawer when folding tablet -> phone
      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: 'https://antigravity.google.com/r/workstation-1',
            data: JSON.stringify({
              type: 'AGY_INBOX_ACTIVE_ROUTE',
              activeUrl: 'https://antigravity.google.com/r/workstation-1',
              activeInstanceUuid: 'workstation-1',
              activeCascadeId: 'iframe-thread-99',
            }),
          },
        });
      });
      mockWindowDimensions = { width: 390, height: 844 };
      await act(async () => {
        tree.update(<App />);
      });
      expect(controls().props.docked).toBe(false);
      expect(controls().props.visible).toBe(false);

      await act(async () => {
        tree.unmount();
      });
    });

    it('delays sidebar reordering when selecting unread/error threads in docked Inbox and Projects views, extends on rapid taps, defers while scrolling, and settles after delay or on phone close', async () => {
      jest.useFakeTimers();
      let tree: ReactTestRenderer | null = null;
      try {
        mockWindowDimensions = { width: 1024, height: 768 };

        mockCookieStore.set('https://antigravity.google.com', {
          SID: { name: 'SID', value: 'sidebar-calm-sid', domain: '.google.com' },
        });
        await backupCookiesFromWebView();
        await saveLastActiveUrl(
          'https://antigravity.google.com/r/workstation-1?p=c%2Fidle-new',
        );
        mockCookieStore.clear();

        await act(async () => {
          tree = renderer.create(<App />);
        });

        const webView = () => tree!.root.findByType('WebView' as any);
        const controls = () => tree!.root.findByType(LeftNavigationDrawer);
        const getInboxCardLabels = () =>
          tree!.root
            .findAllByType('TouchableOpacity' as any)
            .filter(
              (n) =>
                typeof n.props.accessibilityLabel === 'string' &&
                n.props.accessibilityLabel.startsWith('Open thread '),
            )
            .map((n) => n.props.accessibilityLabel);
        const getProjectHeaderLabels = () =>
          tree!.root
            .findAllByType('TouchableOpacity' as any)
            .filter(
              (n) =>
                typeof n.props.accessibilityLabel === 'string' &&
                n.props.accessibilityLabel.startsWith('Project '),
            )
            .map((n) => n.props.accessibilityLabel);

        const buildSnapshotPayload = (overrides?: {
          activeCascadeId?: string;
          u1Viewed?: boolean;
        }) => {
          const activeId = overrides?.activeCascadeId ?? 'idle-new';
          return {
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: Date.now(),
            activeUrl: `https://antigravity.google.com/r/workstation-1?p=c%2F${activeId}`,
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: activeId,
            instances: [
              {
                uuid: 'workstation-1',
                name: 'Primary Box',
                status: 1,
                projects: [
                  {
                    id: 'proj-alpha',
                    name: 'alpha-repo',
                    projectResources: {
                      resources: [{ folderUri: 'file:///work/alpha-repo' }],
                    },
                  },
                  {
                    id: 'proj-beta',
                    name: 'beta-repo',
                    projectResources: {
                      resources: [{ folderUri: 'file:///work/beta-repo' }],
                    },
                  },
                ],
                trajectories: {
                  trajectorySummaries: {
                    'approval-1': {
                      summary: 'Approve deploy',
                      status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER',
                      waitingSteps: [
                        { step: { runCommand: { commandLine: 'npm run deploy' } } },
                      ],
                      lastModifiedTime: '2026-11-22T10:00:00Z',
                      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///work/alpha-repo' }],
                    },
                    'error-1': {
                      summary: 'Broken migration',
                      status: 'CASCADE_RUN_STATUS_IDLE',
                      latestExecutorTerminationReason: 'EXECUTOR_TERMINATION_REASON_ERROR',
                      lastUserInputTime: '2026-11-22T09:00:00Z',
                      lastModifiedTime: '2026-11-22T09:10:00Z',
                      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///work/beta-repo' }],
                    },
                    'unread-1': {
                      summary: 'Older finished chat',
                      status: 'CASCADE_RUN_STATUS_IDLE',
                      lastUserInputTime: '2026-11-22T09:00:00Z',
                      lastModifiedTime: '2026-11-22T09:30:00Z',
                      ...(overrides?.u1Viewed
                        ? { annotations: { lastUserViewTime: '2026-11-22T09:35:00Z' } }
                        : {}),
                      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///work/beta-repo' }],
                    },
                    'unread-2': {
                      summary: 'Second finished chat',
                      status: 'CASCADE_RUN_STATUS_IDLE',
                      lastUserInputTime: '2026-11-22T09:00:00Z',
                      lastModifiedTime: '2026-11-22T09:20:00Z',
                      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///work/beta-repo' }],
                    },
                    'running-1': {
                      summary: 'Live agent run',
                      status: 'CASCADE_RUN_STATUS_RUNNING',
                      lastModifiedTime: '2026-11-22T10:05:00Z',
                      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///work/alpha-repo' }],
                    },
                    'idle-new': {
                      summary: 'Recent idle chat',
                      status: 'CASCADE_RUN_STATUS_IDLE',
                      lastUserInputTime: '2026-11-22T10:10:00Z',
                      lastModifiedTime: '2026-11-22T10:10:00Z',
                      annotations: { lastUserViewTime: '2026-11-22T10:11:00Z' },
                      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///work/alpha-repo' }],
                    },
                  },
                },
              },
            ],
          };
        };

        await act(async () => {
          webView().props.onMessage({
            nativeEvent: {
              url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fidle-new',
              data: JSON.stringify(buildSnapshotPayload()),
            },
          });
        });

        const initialOrder = [
          'Open thread Approve deploy',
          'Open thread Broken migration',
          'Open thread Older finished chat',
          'Open thread Second finished chat',
          'Open thread Live agent run',
          'Open thread Recent idle chat',
        ];
        expect(getInboxCardLabels()).toEqual(initialOrder);
        expect(controls().props.attentionCount).toBe(4);

        // 1. Tap `Older finished chat` -> immediately clears unread -> idle & updates attentionCount,
        //    but keeps its card position pinned (does NOT immediately jump below Live agent run / Recent idle chat).
        const unread1Card = tree!.root.find(
          (n) => n.props.accessibilityLabel === 'Open thread Older finished chat',
        );
        await act(async () => {
          unread1Card.props.onPress();
        });
        expect(controls().props.attentionCount).toBe(3);
        expect(
          controls().props.snapshot.threads.find(
            (t: any) => t.cascadeId === 'unread-1',
          )?.attentionKind,
        ).toBe('idle');
        expect(getInboxCardLabels()).toEqual(initialOrder);

        // Even when a follow-up server poll confirms `unread-1` is read, position stays steady during the hold.
        await act(async () => {
          jest.advanceTimersByTime(500);
          webView().props.onMessage({
            nativeEvent: {
              url: 'https://antigravity.google.com/r/workstation-1?p=c%2Funread-1',
              data: JSON.stringify(
                buildSnapshotPayload({ activeCascadeId: 'unread-1', u1Viewed: true }),
              ),
            },
          });
        });
        expect(getInboxCardLabels()).toEqual(initialOrder);

        // 2. Tap `Second finished chat` 1s later -> resets the settle timer so BOTH stay steady past the first 3s mark!
        await act(async () => {
          jest.advanceTimersByTime(1_000);
        });
        const unread2Card = tree!.root.find(
          (n) => n.props.accessibilityLabel === 'Open thread Second finished chat',
        );
        await act(async () => {
          unread2Card.props.onPress();
        });
        expect(controls().props.attentionCount).toBe(2);
        expect(getInboxCardLabels()).toEqual(initialOrder);

        // At +2000ms after tapping unread-2 (3500ms after tapping unread-1), still held!
        await act(async () => {
          jest.advanceTimersByTime(THREAD_SELECT_REORDER_DELAY_MS - 1_000);
        });
        expect(getInboxCardLabels()).toEqual(initialOrder);

        // Once the full delay elapses after the last tap, both calmly settle into the IDLE section.
        await act(async () => {
          jest.advanceTimersByTime(1_050);
        });
        expect(getInboxCardLabels()).toEqual([
          'Open thread Approve deploy',
          'Open thread Broken migration',
          'Open thread Live agent run',
          'Open thread Recent idle chat',
          'Open thread Older finished chat',
          'Open thread Second finished chat',
        ]);

        // 3. On the `Attention` tab, selecting `Broken migration` (error -> idle) keeps it visible in place
        //    and defers settling while the user is actively dragging the ScrollView.
        const attentionTabBtn = tree!.root.find(
          (n) => n.props.accessibilityLabel === 'Inbox tab Needs Attention',
        );
        await act(async () => {
          attentionTabBtn.props.onPress();
        });
        expect(getInboxCardLabels()).toEqual([
          'Open thread Approve deploy',
          'Open thread Broken migration',
        ]);

        const errorCard = tree!.root.find(
          (n) => n.props.accessibilityLabel === 'Open thread Broken migration',
        );
        await act(async () => {
          errorCard.props.onPress();
        });
        expect(controls().props.attentionCount).toBe(1);
        expect(getInboxCardLabels()).toEqual([
          'Open thread Approve deploy',
          'Open thread Broken migration',
        ]);

        const inboxScrollView = tree!.root
          .findAllByType('ScrollView' as any)
          .find((n) => typeof n.props.onScrollBeginDrag === 'function')!;
        expect(inboxScrollView).toBeDefined();

        // Start dragging before delay expires -> stays held even after THREAD_SELECT_REORDER_DELAY_MS
        await act(async () => {
          inboxScrollView.props.onScrollBeginDrag();
          jest.advanceTimersByTime(THREAD_SELECT_REORDER_DELAY_MS + 100);
        });
        expect(getInboxCardLabels()).toEqual([
          'Open thread Approve deploy',
          'Open thread Broken migration',
        ]);

        // End drag into momentum scroll -> stays held while momentum is decelerating, then settles immediately on momentum end
        await act(async () => {
          inboxScrollView.props.onScrollEndDrag();
          inboxScrollView.props.onMomentumScrollBegin();
          jest.advanceTimersByTime(SCROLL_END_SETTLE_DELAY_MS + 100);
        });
        expect(getInboxCardLabels()).toEqual([
          'Open thread Approve deploy',
          'Open thread Broken migration',
        ]);
        await act(async () => {
          inboxScrollView.props.onMomentumScrollEnd();
        });
        expect(getInboxCardLabels()).toEqual(['Open thread Approve deploy']);

        // 4. In `Projects` mode, tapping a thread in a lower project (`alpha-repo`) keeps group order steady
        //    for THREAD_SELECT_REORDER_DELAY_MS before promoting the newly active project.
        const projectsModeBtn = tree!.root.find(
          (n) => n.props.accessibilityLabel === 'Drawer mode Projects',
        );
        await act(async () => {
          projectsModeBtn.props.onPress();
        });
        // `error-1` is currently active in `beta-repo`, so `beta-repo` is listed first.
        expect(getProjectHeaderLabels()).toEqual([
          'Project beta-repo',
          'Project alpha-repo',
        ]);

        const alphaThreadCard = tree!.root.find(
          (n) =>
            n.props.accessibilityLabel ===
            'Open project thread Recent idle chat',
        );
        await act(async () => {
          alphaThreadCard.props.onPress();
        });
        // Group order stays steady immediately on tap!
        expect(getProjectHeaderLabels()).toEqual([
          'Project beta-repo',
          'Project alpha-repo',
        ]);
        await act(async () => {
          jest.advanceTimersByTime(THREAD_SELECT_REORDER_DELAY_MS + 50);
        });
        expect(getProjectHeaderLabels()).toEqual([
          'Project alpha-repo',
          'Project beta-repo',
        ]);

        // 5. On Phone (overlay modal drawer), tapping an unread thread keeps order steady while
        //    the drawer slides closed (< DRAWER_CLOSE_SETTLE_DELAY_MS), then settles off-screen.
        const inboxModeBtn = tree!.root.find(
          (n) => n.props.accessibilityLabel === 'Drawer mode Inbox',
        );
        await act(async () => {
          inboxModeBtn.props.onPress();
        });
        const allTabBtn = tree!.root.find(
          (n) => n.props.accessibilityLabel === 'Inbox tab All',
        );
        await act(async () => {
          allTabBtn.props.onPress();
        });

        // Switch viewport to phone and send a fresh unread thread
        mockWindowDimensions = { width: 390, height: 844 };
        await act(async () => {
          tree!.update(<App />);
        });
        await act(async () => {
          webView().props.onMessage({
            nativeEvent: {
              url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fidle-new',
              data: JSON.stringify({
                ...buildSnapshotPayload({ activeCascadeId: 'idle-new' }),
                instances: [
                  {
                    uuid: 'workstation-1',
                    name: 'Primary Box',
                    status: 1,
                    trajectories: {
                      trajectorySummaries: {
                        'phone-unread': {
                          summary: 'Phone unread chat',
                          status: 'CASCADE_RUN_STATUS_IDLE',
                          lastUserInputTime: '2026-11-22T09:00:00Z',
                          lastModifiedTime: '2026-11-22T09:15:00Z',
                        },
                        'idle-new': {
                          summary: 'Recent idle chat',
                          status: 'CASCADE_RUN_STATUS_IDLE',
                          lastUserInputTime: '2026-11-22T10:10:00Z',
                          lastModifiedTime: '2026-11-22T10:10:00Z',
                          annotations: { lastUserViewTime: '2026-11-22T10:11:00Z' },
                        },
                      },
                    },
                  },
                ],
              }),
            },
          });
        });
        await act(async () => {
          tree!.root
            .find((n) => n.props.accessibilityLabel === 'Open Antigravity drawer')
            .props.onPress();
        });
        expect(controls().props.visible).toBe(true);
        expect(getInboxCardLabels()).toEqual([
          'Open thread Phone unread chat',
          'Open thread Recent idle chat',
        ]);

        // Tap unread thread on phone -> drawer starts closing, card stays at index 0 mid-slide!
        await act(async () => {
          tree!.root
            .find(
              (n) => n.props.accessibilityLabel === 'Open thread Phone unread chat',
            )
            .props.onPress();
        });
        expect(controls().props.visible).toBe(false);
        await act(async () => {
          jest.advanceTimersByTime(150);
        });
        expect(getInboxCardLabels()).toEqual([
          'Open thread Phone unread chat',
          'Open thread Recent idle chat',
        ]);

        // Once off-screen after DRAWER_CLOSE_SETTLE_DELAY_MS, order settles quietly before reopen!
        await act(async () => {
          jest.advanceTimersByTime(DRAWER_CLOSE_SETTLE_DELAY_MS);
        });
        expect(getInboxCardLabels()).toEqual([
          'Open thread Recent idle chat',
          'Open thread Phone unread chat',
        ]);
      } finally {
        if (tree) {
          await act(async () => {
            tree!.unmount();
          });
        }
        jest.useRealTimers();
      }
    });
  });

  it('opens the drawer by default whenever the screen becomes empty (e.g. after archiving a thread) while respecting manual dismissal, new-chat composing, and non-empty routes', async () => {
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'empty-screen-session', domain: '.google.com' },
    });

    // 1. Authenticated inside an active thread on phone -> drawer stays closed
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
      false,
    );
    expect(controls().props.visible).toBe(false);

    const sendSnapshot = async (params: {
      activeUrl: string;
      activeCascadeId: string | null;
      archivedThread1?: boolean;
      archivedThread2?: boolean;
    }) => {
      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: params.activeUrl,
            data: JSON.stringify({
              type: 'AGY_INBOX_SNAPSHOT',
              fetchedAtMs: Date.now(),
              activeUrl: params.activeUrl,
              activeInstanceUuid: 'workstation-1',
              activeCascadeId: params.activeCascadeId,
              instances: [
                {
                  uuid: 'workstation-1',
                  name: 'Primary Box',
                  status: 1,
                  trajectories: {
                    trajectorySummaries: {
                      'thread-1': {
                        summary: 'First thread',
                        status: 'CASCADE_RUN_STATUS_IDLE',
                        annotations: {
                          archived: Boolean(params.archivedThread1),
                        },
                        lastModifiedTime: '2026-11-20T10:00:00Z',
                      },
                      'thread-2': {
                        summary: 'Second thread',
                        status: 'CASCADE_RUN_STATUS_IDLE',
                        annotations: {
                          archived: Boolean(params.archivedThread2),
                        },
                        lastModifiedTime: '2026-11-20T09:50:00Z',
                      },
                      'old-archived': {
                        summary: 'Old archived thread',
                        status: 'CASCADE_RUN_STATUS_IDLE',
                        annotations: { archived: true },
                        lastModifiedTime: '2026-11-10T09:00:00Z',
                      },
                    },
                  },
                },
              ],
            }),
          },
        });
      });
    };

    await sendSnapshot({
      activeUrl:
        'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-1',
      activeCascadeId: 'thread-1',
    });
    expect(controls().props.visible).toBe(false);

    // 2. Archiving thread-1 navigates iframe to `/` (`AGY_INBOX_ACTIVE_ROUTE` with `activeCascadeId: null`) ->
    //    auto-opens the Inbox drawer AND triggers an Inbox refresh!
    mockWebViewInjectJavaScript.mockClear();
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_ACTIVE_ROUTE',
            activeUrl: 'https://antigravity.google.com/r/workstation-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: null,
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(true);
    expect(controls().props.initialMode).toBe('inbox');
    expect(
      mockWebViewInjectJavaScript.mock.calls.some(
        ([script]) =>
          typeof script === 'string' &&
          script.includes('window.__agyInboxBridge.refresh('),
      ),
    ).toBe(true);

    // 3. Manually closing the drawer on that empty screen stays closed across polling snapshots
    //    and redundant empty-screen notifications until the user enters a thread or resumes app
    await act(async () => {
      controls().props.onClose();
    });
    expect(controls().props.visible).toBe(false);

    await sendSnapshot({
      activeUrl: 'https://antigravity.google.com/r/workstation-1',
      activeCascadeId: null,
      archivedThread1: true,
    });
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_EMPTY_SCREEN',
            reason: 'dom_empty',
            activeUrl: 'https://antigravity.google.com/r/workstation-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: null,
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(false);

    // 4. User selects thread-2, then archives it in place (DOM becomes empty via `AGY_INBOX_EMPTY_SCREEN`) ->
    //    drawer auto-opens again!
    const thread2 = controls().props.snapshot.threads.find(
      (t: any) => t.cascadeId === 'thread-2',
    )!;
    await act(async () => {
      controls().props.onSelectThread(thread2);
    });
    expect(controls().props.visible).toBe(false);

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-2',
          data: JSON.stringify({
            type: 'AGY_INBOX_EMPTY_SCREEN',
            reason: 'dom_empty',
            activeUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-2',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: 'thread-2',
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(true);

    // 5. Fallback safety net: if active thread transitions from live -> `annotations.archived: true`
    //    in `AGY_INBOX_SNAPSHOT` even without a route change or DOM event, drawer opens automatically!
    await act(async () => {
      controls().props.onSelectThread(thread2);
    });
    await sendSnapshot({
      activeUrl:
        'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-2',
      activeCascadeId: 'thread-2',
      archivedThread1: true,
      archivedThread2: false,
    });
    expect(controls().props.visible).toBe(false);

    await sendSnapshot({
      activeUrl:
        'https://antigravity.google.com/r/workstation-1?p=c%2Fthread-2',
      activeCascadeId: 'thread-2',
      archivedThread1: true,
      archivedThread2: true,
    });
    expect(controls().props.visible).toBe(true);

    // 6. Intentionally opening an already-archived thread does NOT force-open the drawer
    await act(async () => {
      controls().props.onClose();
    });
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Fold-archived',
      false,
    );
    await sendSnapshot({
      activeUrl:
        'https://antigravity.google.com/r/workstation-1?p=c%2Fold-archived',
      activeCascadeId: 'old-archived',
      archivedThread1: true,
      archivedThread2: true,
    });
    expect(controls().props.visible).toBe(false);

    // 7. Non-empty sub-routes (`/battle/99`, `isEmptyRoute: false`, `/remote/history`, All Machines `/`)
    //    do NOT auto-open the drawer
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_ACTIVE_ROUTE',
            activeUrl: 'https://antigravity.google.com/r/workstation-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: null,
            isEmptyRoute: false,
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(false);
    // Follow-up snapshot carrying `isEmptyRoute: false` keeps drawer closed on `/battle/99`
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: Date.now(),
            activeUrl: 'https://antigravity.google.com/r/workstation-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: null,
            isEmptyRoute: false,
            instances: [
              { uuid: 'workstation-1', name: 'Dev Box', status: 1, trajectories: {} },
            ],
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(false);
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=battle%2F99',
      false,
    );
    expect(controls().props.visible).toBe(false);
    await navigate('https://antigravity.google.com/remote/history', false);
    expect(controls().props.visible).toBe(false);
    await navigate('https://antigravity.google.com/', false);
    expect(controls().props.visible).toBe(false);

    // 8. Navigating via top-frame Back/archive onto an empty workstation `/r/workstation-1`
    //    or standalone `/remote` when already authenticated DOES open the drawer!
    await navigate('https://antigravity.google.com/r/workstation-1', false);
    expect(controls().props.visible).toBe(true);

    await act(async () => {
      controls().props.onClose();
    });
    await navigate('https://antigravity.google.com/remote/c/cloud-1', false);
    expect(controls().props.visible).toBe(false);
    await navigate('https://antigravity.google.com/remote', false);
    expect(controls().props.visible).toBe(true);

    // 9. Starting `+ New` in Projects tab (`isComposingNewThreadRef = true`) keeps drawer CLOSED
    //    even if `startProjectChat` falls back to overview `/` (`activeCascadeId: null`)
    await act(async () => {
      controls().props.onStartProjectThread!({
        id: 'workstation-1:ws:app',
        projectId: null,
        name: 'my-app',
        workspaceName: 'my-app',
        workspaceUri: 'file:///home/dev/my-app',
        instanceUuid: 'workstation-1',
        instanceName: 'Primary Box',
        source: 'remote-control',
        threads: [],
        latestModifiedAtMs: 0,
        attentionCount: 0,
        urgentCount: 0,
        runningCount: 0,
        hasActiveThread: false,
        newChatUrl: 'https://antigravity.google.com/r/workstation-1',
      });
    });
    expect(controls().props.visible).toBe(false);
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_ACTIVE_ROUTE',
            activeUrl: 'https://antigravity.google.com/r/workstation-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: null,
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(false);

    // 10. On tablet with a manually collapsed docked sidebar, archiving the active thread re-opens the docked sidebar!
    mockWindowDimensions = { width: 1024, height: 768 };
    try {
      await act(async () => {
        tree.update(<App />);
      });
      await navigate(
        'https://antigravity.google.com/r/workstation-1?p=c%2Ftablet-thread',
        false,
      );
      await act(async () => {
        controls().props.onClose();
      });
      expect(controls().props.docked).toBe(true);
      expect(controls().props.visible).toBe(false);

      await act(async () => {
        webView().props.onMessage({
          nativeEvent: {
            url: 'https://antigravity.google.com/r/workstation-1',
            data: JSON.stringify({
              type: 'AGY_INBOX_ACTIVE_ROUTE',
              activeUrl: 'https://antigravity.google.com/r/workstation-1',
              activeInstanceUuid: 'workstation-1',
              activeCascadeId: null,
            }),
          },
        });
      });
      expect(controls().props.visible).toBe(true);
    } finally {
      mockWindowDimensions = { width: 390, height: 844 };
    }
  });

  it('pushes proactive lock-screen notifications immediately on background snapshot arrival without waiting for UI frame commits, and preserves active alerts across transient network errors', async () => {
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'android';
    RNPlatform.Version = 34;

    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'lock-screen-sid', domain: '.google.com' },
    });
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Flock-thread-1',
      false,
    );
    await act(async () => {
      controls().props.onChangeActionNotificationMode?.('all_attention');
    });

    const startIso = new Date(Date.now() - 90_000).toISOString();
    const waitIso = new Date(Date.now() - 5_000).toISOString();

    // 1. Thread starts running in foreground, then phone locks (`AppState` -> 'background')
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Flock-thread-1',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: Date.now(),
            activeUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Flock-thread-1',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: 'lock-thread-1',
            instances: [
              {
                uuid: 'workstation-1',
                name: 'Primary Box',
                status: 1,
                trajectories: {
                  trajectorySummaries: {
                    'lock-thread-1': {
                      summary: 'Run production migration',
                      status: 'CASCADE_RUN_STATUS_RUNNING',
                      notFullyIdle: true,
                      lastUserInputTime: startIso,
                      lastModifiedTime: startIso,
                    },
                  },
                },
              },
            ],
          }),
        },
      });
    });

    await act(async () => {
      for (const listener of mockAppStateListeners) {
        listener('background');
      }
    });

    (syncNativeActionNotification as jest.Mock).mockClear();
    (clearNativeActionNotification as jest.Mock).mockClear();

    // 2. While phone is locked, native background heartbeat delivers a snapshot where
    //    `lock-thread-1` asks for command approval. Verify `syncNativeActionNotification`
    //    is invoked SYNCHRONOUSLY inside `onMessage` before React flushes passive effects,
    //    and is NOT double-posted once `act()` completes!
    const approvalPayload = {
      type: 'AGY_INBOX_SNAPSHOT',
      fetchedAtMs: Date.now(),
      activeUrl:
        'https://antigravity.google.com/r/workstation-1?p=c%2Flock-thread-1',
      activeInstanceUuid: 'workstation-1',
      activeCascadeId: 'lock-thread-1',
      instances: [
        {
          uuid: 'workstation-1',
          name: 'Primary Box',
          status: 1,
          trajectories: {
            trajectorySummaries: {
              'lock-thread-1': {
                summary: 'Run production migration',
                status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER',
                waitingSteps: [
                  { step: { runCommand: { commandLine: 'psql -f prod.sql' } } },
                ],
                lastUserInputTime: startIso,
                lastModifiedTime: waitIso,
              },
            },
          },
        },
      ],
    };

    let syncCallsBeforeReactFlush = 0;
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Flock-thread-1',
          data: JSON.stringify(approvalPayload),
        },
      });
      syncCallsBeforeReactFlush = (syncNativeActionNotification as jest.Mock)
        .mock.calls.length;
    });

    expect(syncCallsBeforeReactFlush).toBe(1);
    expect(syncNativeActionNotification).toHaveBeenCalledTimes(1);
    expect(syncNativeActionNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        count: 1,
        title: '1 action open • Primary Box',
        body: 'Run production migration — Approve command: psql -f prod.sql',
        deepLinkUrl:
          'antigravity-remote://r/workstation-1?p=c%2Flock-thread-1',
        shouldAlert: true,
      }),
    );

    // 3. A transient background poll error snapshot preserving cached instances
    //    must NOT cancel the lock-screen notification or cause a duplicate re-chime.
    (syncNativeActionNotification as jest.Mock).mockClear();
    (clearNativeActionNotification as jest.Mock).mockClear();
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Flock-thread-1',
          data: JSON.stringify({
            ...approvalPayload,
            fetchedAtMs: Date.now() + 20_000,
            error: 'ListInstances timeout',
          }),
        },
      });
    });
    expect(clearNativeActionNotification).not.toHaveBeenCalled();
    expect(syncNativeActionNotification).not.toHaveBeenCalled();
  });

  it('prevents spurious re-alert when tapping a notification deep link (C2), respects /remote manual dismissal (H5), and clears composing state & stale activeCascadeId on workstation switch and Back (M13/M14)', async () => {
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'android';
    RNPlatform.Version = 34;
    await act(async () => {
      tree.unmount();
    });
    await act(async () => {
      tree = renderer.create(<App />);
    });
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'c2-h5-session', domain: '.google.com' },
    });

    // 1. C2: Notification deep-link tap marks the thread read and clears OS notification
    //    WITHOUT Step 2c firing a spurious `shouldAlert: true` re-chime!
    await navigate(
      'https://antigravity.google.com/r/workstation-1?p=c%2Fother-thread',
      false,
    );
    await act(async () => {
      controls().props.onChangeActionNotificationMode?.('all_attention');
    });
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-1?p=c%2Fother-thread',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: Date.now(),
            activeUrl:
              'https://antigravity.google.com/r/workstation-1?p=c%2Fother-thread',
            activeInstanceUuid: 'workstation-1',
            activeCascadeId: 'other-thread',
            instances: [
              {
                uuid: 'workstation-1',
                name: 'Dev Box',
                status: 1,
                trajectories: {
                  'other-thread': {
                    summary: 'Current thread',
                    status: 'CASCADE_RUN_STATUS_IDLE',
                    lastModifiedTime: '2026-11-21T08:00:00Z',
                    lastUserViewTime: '2026-11-21T08:01:00Z',
                  },
                  'alert-thread': {
                    summary: 'Finished migration',
                    status: 'CASCADE_RUN_STATUS_IDLE',
                    annotations: { markedAsUnread: true },
                    lastModifiedTime: '2026-11-21T08:05:00Z',
                    lastUserViewTime: '2026-11-21T08:00:00Z',
                  },
                },
              },
            ],
          }),
        },
      });
    });
    expect(syncNativeActionNotification).toHaveBeenCalledTimes(1);

    (syncNativeActionNotification as jest.Mock).mockClear();
    (clearNativeActionNotification as jest.Mock).mockClear();
    await act(async () => {
      for (const listener of mockLinkingListeners) {
        listener({
          url: 'antigravity-remote://r/workstation-1?p=c%2Falert-thread',
        });
      }
    });
    expect(clearNativeActionNotification).toHaveBeenCalled();
    expect(syncNativeActionNotification).not.toHaveBeenCalled();

    // 2. H5: Manual dismissal on `/remote` stays dismissed across AGY_INBOX_EMPTY_SCREEN + AGY_INBOX_SNAPSHOT
    await navigate('https://antigravity.google.com/remote', false);
    expect(controls().props.visible).toBe(true);
    await act(async () => {
      controls().props.onClose();
    });
    expect(controls().props.visible).toBe(false);

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/remote',
          data: JSON.stringify({
            type: 'AGY_INBOX_EMPTY_SCREEN',
            reason: 'route_overview',
            activeUrl: 'https://antigravity.google.com/remote',
            activeInstanceUuid: null,
            activeCascadeId: null,
          }),
        },
      });
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/remote',
          data: JSON.stringify({
            type: 'AGY_INBOX_SNAPSHOT',
            fetchedAtMs: Date.now() + 1000,
            activeUrl: 'https://antigravity.google.com/remote',
            activeInstanceUuid: null,
            activeCascadeId: null,
            instances: [],
          }),
        },
      });
    });
    expect(controls().props.visible).toBe(false);

    // 3. M14: Starting `+ New` composer then switching workstation clears composing flag
    await act(async () => {
      controls().props.onStartProjectThread({
        id: 'workstation-1:project:p1',
        projectId: 'p1',
        name: 'App',
        workspaceName: 'app',
        workspaceUri: 'file:///home/dev/app',
        instanceUuid: 'workstation-1',
        instanceName: 'Dev Box',
        source: 'remote-control',
        threads: [],
        latestModifiedAtMs: 0,
        attentionCount: 0,
        urgentCount: 0,
        runningCount: 0,
        hasActiveThread: false,
        newChatUrl: 'https://antigravity.google.com/r/workstation-1',
      });
    });
    // Explicit workstation switch clears composing state
    await act(async () => {
      controls().props.onNavigateToUrl(
        'https://antigravity.google.com/r/workstation-2',
      );
    });
    await navigate('https://antigravity.google.com/r/workstation-2', false);
    expect(controls().props.visible).toBe(true);
  });

  it('shows the 4-step Quick Intro Tour on first launch with hidden sidebar handle and Off defaults, explains Desktop/CLI Remote Control setup, lets users configure notifications/permissions and opt-in keep-alive, supports Back/Skip, and replays from Settings', async () => {
    const RNPlatform = require('react-native').Platform;
    RNPlatform.OS = 'android';
    RNPlatform.Version = 35;

    await act(async () => {
      tree.unmount();
    });
    mockSecureStoreData.clear();
    mockPermissionsCheck.mockReset().mockResolvedValue(false);
    mockPermissionsRequest.mockReset().mockResolvedValue('denied');
    (configureNativeKeepAlive as jest.Mock).mockClear();

    await act(async () => {
      tree = renderer.create(<App />);
    });

    // 1. Fresh install opens Intro Tour on Step 1 with both settings Off, zero premature permission/FGS calls,
    //    and the closed sidebar handle completely hidden so it never overlays onboarding controls/checkboxes.
    const findOverlay = () =>
      tree.root
        .findAllByType('View' as any)
        .find((node) => node.props.testID === 'intro-tour-overlay');
    const findBtn = (label: string) =>
      tree.root
        .findAllByType('TouchableOpacity' as any)
        .find((node) => node.props.accessibilityLabel === label);

    expect(findOverlay()).toBeDefined();
    expect(controls().props.hideHandle).toBe(true);
    expect(findBtn('Open Antigravity drawer')).toBeUndefined();
    expect(controls().props.keepAliveMinutes).toBe(0);
    expect(controls().props.actionNotificationMode).toBe('off');
    expect(mockPermissionsRequest).not.toHaveBeenCalled();
    expect(configureNativeKeepAlive).toHaveBeenLastCalledWith(false, 0, false);

    // Step 1 exposes canonical Friction Ventures Privacy Policy & Terms of Service links
    await act(async () => {
      findBtn('Intro tour Privacy Policy')!.props.onPress();
      findBtn('Intro tour Terms of Service')!.props.onPress();
    });
    expect(mockOpenURL).toHaveBeenCalledWith(
      'https://frictionventures.com/antigravity-remote/privacy-policy',
    );
    expect(mockOpenURL).toHaveBeenCalledWith(
      'https://frictionventures.com/antigravity-remote/terms-of-service',
    );

    // 2. Step 1 -> Step 2 (Connect Desktop App & CLI): shows exact Remote Control CLI commands and opens official docs link
    await act(async () => {
      findBtn('Intro tour next')!.props.onPress();
    });
    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (node) =>
            typeof node.props.children === 'string' &&
            node.props.children.includes('agy remote-control start'),
        ),
    ).toBe(true);
    const docsBtn = findBtn('Open official Remote Control guide');
    expect(docsBtn).toBeDefined();
    await act(async () => {
      docsBtn!.props.onPress();
    });
    expect(mockOpenURL).toHaveBeenCalledWith(
      'https://antigravity.google/docs/remote-control',
    );

    // 3. Step 2 -> Step 3 (Action Notifications): choosing All Attention requests POST_NOTIFICATIONS,
    //    sidebar handle stays hidden over the radio options, denied path shows Open System Settings CTA,
    //    and returning to app after granting updates badge live.
    await act(async () => {
      findBtn('Intro tour next')!.props.onPress();
    });
    expect(findBtn('Open Antigravity drawer')).toBeUndefined();
    await act(async () => {
      findBtn('Tour notifications All Attention')!.props.onPress();
    });
    expect(controls().props.actionNotificationMode).toBe('all_attention');
    expect(controls().props.keepAliveMinutes).toBe(0);
    expect(mockPermissionsRequest).toHaveBeenCalledWith(
      'android.permission.POST_NOTIFICATIONS',
    );
    expect(mockPermissionsRequest).toHaveBeenCalledTimes(1);
    // Switching between Approvals and All Attention after a denial must NOT re-prompt
    // Android's OS permission dialog (avoiding Android's 2-strike permanent denial trap).
    await act(async () => {
      findBtn('Tour notifications Approvals')!.props.onPress();
    });
    await act(async () => {
      findBtn('Tour notifications All Attention')!.props.onPress();
    });
    expect(mockPermissionsRequest).toHaveBeenCalledTimes(1);
    const openSettingsBtn = findBtn('Intro tour open settings');
    expect(openSettingsBtn).toBeDefined();
    await act(async () => {
      openSettingsBtn!.props.onPress();
    });
    expect(mockOpenSettings).toHaveBeenCalledTimes(1);

    // Simulate returning from Android System Settings with permission now granted
    mockPermissionsCheck.mockResolvedValue(true);
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('active');
    });
    expect(findBtn('Intro tour open settings')).toBeUndefined();
    expect(
      tree.root
        .findAllByType('Text' as any)
        .some(
          (node) =>
            node.props.children === 'Notification permission granted',
        ),
    ).toBe(true);

    // 4. Step 3 -> Step 4 (Background Keep-Alive): Off is selected by default; user explicitly opts into 30m
    await act(async () => {
      findBtn('Intro tour next')!.props.onPress();
    });
    expect(findBtn('Tour keep-alive Off')!.props.accessibilityState?.selected).toBe(
      true,
    );
    await act(async () => {
      findBtn('Tour keep-alive 30m')!.props.onPress();
    });
    expect(controls().props.keepAliveMinutes).toBe(30);

    // 5. Android hardware Back inside Step 4 returns to Step 3 rather than closing the app or WebView
    let handledBack = false;
    await act(async () => {
      for (const listener of mockBackPressListeners) {
        handledBack = listener() || handledBack;
      }
    });
    expect(handledBack).toBe(true);
    expect(findBtn('Tour notifications All Attention')).toBeDefined();

    // Advance back to Step 4 and finish -> persists completion, closes overlay, and restores sidebar handle
    await act(async () => {
      findBtn('Intro tour next')!.props.onPress();
    });
    await act(async () => {
      findBtn('Intro tour finish')!.props.onPress();
    });
    expect(findOverlay()).toBeUndefined();
    expect(controls().props.hideHandle).toBe(false);
    expect(findBtn('Open Antigravity drawer')).toBeDefined();
    expect(mockSecureStoreData.get('agy_intro_tour_seen_v1')).toBe('true');

    // 6. Reopening from Settings -> Quick Intro Tour & Permissions opens Step 1 (hiding handle again) and Skip closes cleanly
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'tour-replay-session', domain: '.google.com' },
    });
    await navigate('https://antigravity.google.com/r/workstation-1', false);
    await act(async () => {
      findBtn('Drawer mode Settings')!.props.onPress();
    });
    const replayTourBtn = findBtn('Open quick intro tour');
    expect(replayTourBtn).toBeDefined();
    await act(async () => {
      replayTourBtn!.props.onPress();
    });
    expect(findOverlay()).toBeDefined();
    expect(findBtn('Open Antigravity drawer')).toBeUndefined();
    await act(async () => {
      findBtn('Intro tour skip')!.props.onPress();
    });
    expect(findOverlay()).toBeUndefined();
    expect(findBtn('Open Antigravity drawer')).toBeDefined();
  });

  it('clears the yellow handle immediately and suppresses redundant notifications after answering a question via AGY_INBOX_USER_INTERACTION', async () => {
    mockCookieStore.set('https://antigravity.google.com', {
      SID: { name: 'SID', value: 'answer-session', domain: '.google.com' },
    });
    await navigate(
      'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
      false,
    );
    await act(async () => {
      controls().props.onChangeActionNotificationMode?.('all_attention');
    });

    const drawer = () => controls();

    // 1. Agent asks a clarifying question while user is in background -> notification alerts & handle is urgent (yellow)
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('background');
    });
    const syncNotifMock = syncNativeActionNotification as jest.Mock;
    const clearNotifMock = clearNativeActionNotification as jest.Mock;
    syncNotifMock.mockClear();
    clearNotifMock.mockClear();

    const questionSnapshotPayload = {
      type: 'AGY_INBOX_SNAPSHOT',
      fetchedAtMs: Date.now(),
      activeUrl: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
      activeInstanceUuid: 'workstation-q',
      activeCascadeId: 'chat-question',
      instances: [
        {
          uuid: 'workstation-q',
          name: 'Dev Workstation',
          status: 1,
          trajectories: {
            'chat-question': {
              summary: 'Database Migration',
              status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER',
              waitingSteps: [
                {
                  step: {
                    askQuestion: {
                      questions: [{ question: 'Use Postgres or SQLite?' }],
                    },
                  },
                },
              ],
              stepCount: 8,
              lastModifiedTime: '2026-11-22T13:00:00Z',
            },
          },
        },
      ],
    };

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
          data: JSON.stringify(questionSnapshotPayload),
        },
      });
    });

    expect(drawer().props.urgentAttentionCount).toBe(1);
    expect(syncNotifMock).toHaveBeenCalledTimes(1);
    expect(syncNotifMock.mock.calls[0][0].shouldAlert).toBe(true);

    // 2. User returns to foreground to answer the question -> notification clears
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('active');
    });
    expect(clearNotifMock).toHaveBeenCalled();

    // 3. User answers the question -> bridge emits AGY_INBOX_USER_INTERACTION
    //    Handle immediately clears yellow (urgentAttentionCount -> 0, runningCount -> 1)
    syncNotifMock.mockClear();
    clearNotifMock.mockClear();
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
          data: JSON.stringify({
            type: 'AGY_INBOX_USER_INTERACTION',
            instanceUuid: 'workstation-q',
            cascadeId: 'chat-question',
            action: 'interact',
            interactedAtMs: Date.now(),
          }),
        },
      });
    });

    expect(drawer().props.urgentAttentionCount).toBe(0);
    expect(drawer().props.runningCount).toBe(1);

    // 4. Even if the user immediately switches apps AND a stale pre-answer snapshot arrives,
    //    NO redundant notification is posted for the answered question and handle stays green!
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('background');
    });
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
          data: JSON.stringify({
            ...questionSnapshotPayload,
            fetchedAtMs: Date.now() + 200,
          }),
        },
      });
    });

    expect(drawer().props.urgentAttentionCount).toBe(0);
    expect(drawer().props.runningCount).toBe(1);
    expect(syncNotifMock).not.toHaveBeenCalled();

    // 5. If the agent asks a genuinely DIFFERENT follow-up question, it immediately alerts!
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
          data: JSON.stringify({
            ...questionSnapshotPayload,
            fetchedAtMs: Date.now() + 500,
            instances: [
              {
                ...questionSnapshotPayload.instances[0],
                trajectories: {
                  'chat-question': {
                    summary: 'Database Migration',
                    status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER',
                    waitingSteps: [
                      {
                        step: {
                          askQuestion: {
                            questions: [{ question: 'Run migrations now?' }],
                          },
                        },
                      },
                    ],
                    stepCount: 10,
                    lastModifiedTime: '2026-11-22T13:00:05Z',
                  },
                },
              },
            ],
          }),
        },
      });
    });

    expect(drawer().props.urgentAttentionCount).toBe(1);
    expect(syncNotifMock).toHaveBeenCalledTimes(1);
    expect(syncNotifMock.mock.calls[0][0].shouldAlert).toBe(true);
    expect(syncNotifMock.mock.calls[0][0].body).toContain(
      'Run migrations now?',
    );

    // 6. Answering a bubbled subagent prompt clears the parent thread's yellow handle immediately!
    syncNotifMock.mockClear();
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('active');
    });
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
          data: JSON.stringify({
            ...questionSnapshotPayload,
            fetchedAtMs: Date.now() + 800,
            instances: [
              {
                ...questionSnapshotPayload.instances[0],
                trajectories: {
                  'chat-question': {
                    summary: 'Database Migration',
                    status: 'CASCADE_RUN_STATUS_IDLE',
                    hasRunningSubagents: true,
                    stepCount: 11,
                    lastModifiedTime: '2026-11-22T13:00:10Z',
                  },
                  'subagent-db': {
                    summary: 'DB Helper',
                    status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER',
                    waitingSteps: [
                      { step: { runCommand: { commandLine: 'psql -c "\\dt"' } } },
                    ],
                    trajectoryMetadata: {
                      parentConversationId: 'chat-question',
                      subagentSpec: { role: 'DB Helper' },
                    },
                    stepCount: 2,
                    lastModifiedTime: '2026-11-22T13:00:11Z',
                  },
                },
              },
            ],
          }),
        },
      });
    });
    expect(drawer().props.urgentAttentionCount).toBe(1);

    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
          data: JSON.stringify({
            type: 'AGY_INBOX_USER_INTERACTION',
            instanceUuid: 'workstation-q',
            cascadeId: 'subagent-db',
            action: 'interact',
            interactedAtMs: Date.now(),
          }),
        },
      });
    });
    expect(drawer().props.urgentAttentionCount).toBe(0);
    expect(drawer().props.runningCount).toBe(1);

    // 7. Sending a normal chat message on an idle thread must NOT suppress a brand-new approval arriving 1s later!
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
          data: JSON.stringify({
            ...questionSnapshotPayload,
            fetchedAtMs: Date.now() + 1200,
            instances: [
              {
                ...questionSnapshotPayload.instances[0],
                trajectories: {
                  'chat-question': {
                    summary: 'Database Migration',
                    status: 'CASCADE_RUN_STATUS_IDLE',
                    stepCount: 12,
                    lastModifiedTime: '2026-11-22T13:00:20Z',
                    annotations: { lastUserViewTime: '2026-11-22T13:00:21Z' },
                  },
                },
              },
            ],
          }),
        },
      });
    });
    expect(drawer().props.urgentAttentionCount).toBe(0);

    // User sends a regular message while idle
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
          data: JSON.stringify({
            type: 'AGY_INBOX_USER_INTERACTION',
            instanceUuid: 'workstation-q',
            cascadeId: 'chat-question',
            action: 'interact',
            interactedAtMs: Date.now(),
          }),
        },
      });
    });

    // User switches away and agent immediately asks for approval -> MUST show urgent & alert!
    await act(async () => {
      for (const listener of mockAppStateListeners) listener('background');
    });
    syncNotifMock.mockClear();
    await act(async () => {
      webView().props.onMessage({
        nativeEvent: {
          url: 'https://antigravity.google.com/r/workstation-q?p=c%2Fchat-question',
          data: JSON.stringify({
            ...questionSnapshotPayload,
            fetchedAtMs: Date.now() + 1600,
            instances: [
              {
                ...questionSnapshotPayload.instances[0],
                trajectories: {
                  'chat-question': {
                    summary: 'Database Migration',
                    status: 'CASCADE_RUN_STATUS_WAITING_FOR_USER',
                    waitingSteps: [
                      { step: { runCommand: { commandLine: 'npm run migrate' } } },
                    ],
                    stepCount: 13,
                    lastModifiedTime: '2026-11-22T13:00:25Z',
                  },
                },
              },
            ],
          }),
        },
      });
    });
    expect(drawer().props.urgentAttentionCount).toBe(1);
    expect(syncNotifMock).toHaveBeenCalledTimes(1);
    expect(syncNotifMock.mock.calls[0][0].shouldAlert).toBe(true);
  });
});
