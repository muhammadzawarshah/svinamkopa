import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

import 'platform_api.dart';

/// Phone notifications for the signed-in customer, plus the inbox badge.
///
/// The server writes every notification to the in-app inbox whether or not
/// push is set up, so the badge works on its own. Push to the lock screen is
/// layered on top and switched on only when the Firebase keys are passed at
/// build time — no `GoogleService-Info.plist` to forget, and a build without
/// keys simply skips it:
///
///     flutter run \
///       --dart-define=FIREBASE_API_KEY=... \
///       --dart-define=FIREBASE_APP_ID=... \
///       --dart-define=FIREBASE_SENDER_ID=... \
///       --dart-define=FIREBASE_PROJECT_ID=...
class PushService {
  PushService._();

  static final PushService instance = PushService._();

  static const _apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const _appId = String.fromEnvironment('FIREBASE_APP_ID');
  static const _senderId = String.fromEnvironment('FIREBASE_SENDER_ID');
  static const _projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');

  /// Unread notifications, for the bell on the dashboard.
  final ValueNotifier<int> unread = ValueNotifier(0);

  bool _initialized = false;
  String? _token;

  bool get configured =>
      !kIsWeb &&
      _apiKey.isNotEmpty &&
      _appId.isNotEmpty &&
      _senderId.isNotEmpty &&
      _projectId.isNotEmpty;

  /// Called once the customer is signed in. Never throws: a phone that says
  /// no to notifications, or a build without keys, still gets the inbox.
  Future<void> start() async {
    await refreshUnread();
    if (!configured) return;
    try {
      if (!_initialized) {
        await Firebase.initializeApp(
          options: const FirebaseOptions(
            apiKey: _apiKey,
            appId: _appId,
            messagingSenderId: _senderId,
            projectId: _projectId,
          ),
        );
        final messaging = FirebaseMessaging.instance;
        // iOS hides notifications while the app is open unless told otherwise.
        await messaging.setForegroundNotificationPresentationOptions(
          alert: true,
          badge: true,
          sound: true,
        );
        FirebaseMessaging.onMessage.listen((_) => refreshUnread());
        FirebaseMessaging.onMessageOpenedApp.listen((_) => refreshUnread());
        // Registration tokens, not the newer installation IDs: the API sends
        // through FCM HTTP v1's `token` target, which is what these are for.
        // ignore: deprecated_member_use
        messaging.onTokenRefresh.listen(_register);
        _initialized = true;
      }

      final messaging = FirebaseMessaging.instance;
      final settings = await messaging.requestPermission();
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;
      // On iOS, FCM can only issue a token once Apple has issued its own.
      if (defaultTargetPlatform == TargetPlatform.iOS &&
          await messaging.getAPNSToken() == null) {
        return;
      }
      // ignore: deprecated_member_use
      final token = await messaging.getToken();
      if (token != null) await _register(token);
    } catch (error) {
      debugPrint('Push notifications unavailable: $error');
    }
  }

  Future<void> _register(String token) async {
    _token = token;
    final platform = defaultTargetPlatform == TargetPlatform.iOS
        ? 'ios'
        : 'android';
    try {
      await PlatformApi.instance.registerDevice(token, platform);
    } catch (error) {
      debugPrint('Could not register this phone for push: $error');
    }
  }

  /// Called before sign-out, while the session can still authenticate, so a
  /// shared phone stops receiving the previous account's notifications.
  Future<void> stop() async {
    final token = _token;
    _token = null;
    unread.value = 0;
    if (token == null) return;
    try {
      await PlatformApi.instance.removeDevice(token);
    } catch (_) {
      // Signing out must never be blocked by this.
    }
  }

  Future<void> refreshUnread() async {
    try {
      unread.value = (await PlatformApi.instance.notifications()).unread;
    } catch (_) {
      // Offline or signed out: keep the last count.
    }
  }
}
