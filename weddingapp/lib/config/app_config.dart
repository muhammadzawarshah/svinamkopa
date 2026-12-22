import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'guest_session.dart';

/// Central configuration for talking to the shared wedding platform backend
/// (`apps/api`, the same NestJS server the website and admin dashboard use).
///
/// The base URL can be set three ways (highest priority first):
///   1. A runtime override saved from the in-app "Server settings" dialog
///      (persisted with shared_preferences) — lets a real phone reach the dev
///      backend on the LAN without rebuilding.
///   2. A compile-time define:
///        flutter run --dart-define=API_BASE_URL=http://192.168.1.20:4000/api
///   3. The built-in default: the live server ([productionBaseUrl]) in a
///      release build; in debug, the developer's machine, reached as 10.0.2.2
///      from the Android emulator and as localhost from the iOS simulator.
///
/// To run a debug build against the live server:
///
///     flutter run --dart-define=API_BASE_URL=https://svinamkopa.lv/api
///
/// A phone that lands on an unreachable backend anyway is not left guessing:
/// the storefront says it cannot reach the server and offers the settings
/// dialog, so a tester can point the build at a real host by hand.
class AppConfig {
  AppConfig._();

  static const String _definedBaseUrl = String.fromEnvironment('API_BASE_URL');

  /// The live Wedding Studio API that svinamkopa.lv serves.
  static const String productionBaseUrl = 'https://svinamkopa.lv/api';

  /// `10.0.2.2` is how the Android emulator reaches the developer's machine;
  /// the iOS simulator and desktop builds share the Mac's network and reach
  /// it as `localhost`. Using the Android address everywhere left the iPhone
  /// simulator unable to reach a perfectly healthy local server.
  static String get _defaultBaseUrl {
    if (_definedBaseUrl.isNotEmpty) return _definedBaseUrl;
    // A release build without the define still reaches the live platform
    // rather than a loopback address that means nothing on a customer's phone.
    if (kReleaseMode) return productionBaseUrl;
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      return 'http://10.0.2.2:4000/api';
    }
    return 'http://localhost:4000/api';
  }

  /// External Stripe/PayPal purchases are hidden on iOS (App Store Guideline 3.1.1).
  static bool get externalPurchasesEnabled =>
      kIsWeb || defaultTargetPlatform != TargetPlatform.iOS;

  static const String _prefsKey = 'api_base_url';
  static const String _tenantKey = 'tenant_slug';

  /// Which wedding this installation is showing.
  ///
  /// One app serves every couple: the backend keeps each wedding's content in
  /// its own workspace and picks the right one from the `X-Tenant` header, so
  /// the guest joins with the code on their invitation rather than us shipping
  /// a separate build per client.
  ///
  /// Empty until the guest has joined a wedding, and — importantly — never
  /// guessed: an unset value makes the API fall back to its default workspace,
  /// which is why the join screen refuses to continue without one.
  static String _tenantSlug = const String.fromEnvironment('TENANT_SLUG');

  /// The wedding code currently in use, or an empty string before joining.
  static String get tenantSlug => _tenantSlug;

  static bool get hasTenant => _tenantSlug.trim().isNotEmpty;

  /// Human-readable name of the joined wedding, shown on the login screen so
  /// a guest can see at a glance that they are in the right place.
  static String tenantName = '';

  /// What this wedding has paid for: `memories`, `website`, or both.
  ///
  /// The backend is the authority here and refuses the routes a wedding has
  /// not bought — this list only stops the app from offering a screen that
  /// would open onto an error. It is refreshed on every launch, because a
  /// package can lapse between one opening and the next.
  static final ValueNotifier<List<String>> tenantFeatures =
      ValueNotifier<List<String>>(const <String>[]);

  /// Whether [tenantFeatures] has been filled in at least once.
  ///
  /// An empty list is genuinely ambiguous without this: it means both "we have
  /// not asked the server yet" and "this wedding's package has lapsed". The
  /// two need opposite behaviour — show everything while we are still
  /// checking, show nothing once we know there is nothing — so the state is
  /// tracked rather than guessed from the list being empty.
  static bool tenantFeaturesLoaded = false;

  /// Which package a home-screen tile needs, or null when it needs none.
  ///
  /// Mirrors what the API actually gates: everything under `/wedding` is the
  /// website package, everything under `/uploads` is memories. The assistant
  /// and the admin dashboard are gated by neither.
  static String? featureForTile(String title) => switch (title) {
    'Social Feed & Reels' || 'Upload Memories' => 'memories',
    'Live Stream' ||
    'Transport' ||
    'Send Gift' ||
    'Itinerary' ||
    'Gallery' ||
    'Location' ||
    'Family' => 'website',
    _ => null,
  };

  /// Whether a tile should be shown at all.
  ///
  /// Until the package has been read once, everything is shown: hiding the
  /// whole app over a dropped network request would be far worse than a screen
  /// that says it could not load. Once it *has* been read, an empty list is a
  /// real answer — the wedding's package has lapsed — and the tiles that would
  /// only ever error are hidden.
  static bool canShowTile(String title) {
    final needed = featureForTile(title);
    if (needed == null) return true;
    if (!tenantFeaturesLoaded) return true;
    return tenantFeatures.value.contains(needed);
  }

  /// True when the package is known and covers nothing — the wedding is live
  /// but has paid for neither product, so the app has only the assistant to
  /// offer and should say so rather than look empty.
  static bool get tenantHasNoPackage =>
      tenantFeaturesLoaded && tenantFeatures.value.isEmpty;

  /// The currently active base URL (including the `/api` prefix). Mutable so the
  /// user can repoint the app at runtime; reads always reflect the latest value.
  static String _baseUrl = _defaultBaseUrl;

  /// REST API root, including the `/api` global prefix configured in
  /// `apps/api/src/main.ts`.
  static String get apiBaseUrl => _baseUrl;

  /// The compile-time / built-in default, shown as a hint in the settings UI.
  static String get defaultBaseUrl => _defaultBaseUrl;

  /// Whether the last backend read succeeded. The UI listens to this to show an
  /// "offline / demo data" banner so it's obvious when the server is unreachable
  /// and the app is falling back to bundled content.
  static final ValueNotifier<bool> backendOnline = ValueNotifier<bool>(true);

  /// Loads any saved URL override. Call once from `main()` before `runApp`.
  static Future<void> init() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(_prefsKey);
      if (saved != null && saved.trim().isNotEmpty) {
        _baseUrl = saved.trim();
      }
      final tenant = prefs.getString(_tenantKey);
      if (tenant != null && tenant.trim().isNotEmpty) {
        _tenantSlug = tenant.trim();
      }
      tenantName = prefs.getString('${_tenantKey}_name') ?? '';
      _reactorId = prefs.getString(_reactorKey) ?? '';
      final cached = prefs.getStringList('${_tenantKey}_features');
      if (cached != null) {
        tenantFeatures.value = cached;
        tenantFeaturesLoaded = true;
      }
    } catch (_) {
      // Storage unavailable -> keep the default; the app still works.
    }
  }

  /// Saves and activates a new backend URL. Trailing slashes are trimmed and a
  /// missing `/api` suffix is added so users can paste just `host:port`.
  static Future<void> setApiBaseUrl(String url) async {
    _baseUrl = normalize(url);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_prefsKey, _baseUrl);
    } catch (_) {
      // Best-effort persistence; the in-memory value is already updated.
    }
  }

  /// Joins this installation to one wedding. Called by the join screen after
  /// the backend has confirmed the code actually resolves to a live wedding.
  static Future<void> setTenant(
    String slug, {
    String name = '',
    List<String> features = const <String>[],
  }) async {
    _tenantSlug = slug.trim().toLowerCase();
    tenantName = name;
    tenantFeatures.value = features;
    tenantFeaturesLoaded = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_tenantKey, _tenantSlug);
      await prefs.setString('${_tenantKey}_name', name);
      await prefs.setStringList('${_tenantKey}_features', features);
    } catch (_) {
      // Best-effort persistence; the in-memory value is already updated.
    }
  }

  /// Updates the cached package after a fresh read from the backend, without
  /// touching which wedding is joined.
  static Future<void> setTenantFeatures(List<String> features, {String? name}) async {
    tenantFeatures.value = features;
    tenantFeaturesLoaded = true;
    if (name != null && name.isNotEmpty) tenantName = name;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList('${_tenantKey}_features', features);
      if (name != null && name.isNotEmpty) {
        await prefs.setString('${_tenantKey}_name', name);
      }
    } catch (_) {}
  }

  /// Leaves the current wedding, sending the app back to the join screen.
  ///
  /// The guest's own login goes with it. A pass into a wedding this phone has
  /// left is not a pass into the next one, and leaving it behind would let a
  /// borrowed phone walk into the new wedding on the old guest's identity.
  static Future<void> clearTenant() async {
    await GuestSession.clear();
    _tenantSlug = '';
    tenantName = '';
    tenantFeatures.value = const <String>[];
    tenantFeaturesLoaded = false;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_tenantKey);
      await prefs.remove('${_tenantKey}_name');
      await prefs.remove('${_tenantKey}_features');
    } catch (_) {}
  }

  /// Restores the built-in default URL and clears the saved override.
  static Future<void> resetApiBaseUrl() async {
    _baseUrl = _defaultBaseUrl;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_prefsKey);
    } catch (_) {}
  }

  /// Cleans up user-entered URLs: trims spaces/trailing slashes and ensures the
  /// `/api` suffix the backend expects.
  static String normalize(String raw) {
    var url = raw.trim();
    while (url.endsWith('/')) {
      url = url.substring(0, url.length - 1);
    }
    if (url.isEmpty) return _defaultBaseUrl;
    if (!url.endsWith('/api')) url = '$url/api';
    return url;
  }

  /// Origin (no `/api`) used to resolve relative media paths the API returns,
  /// e.g. `/uploads/123.jpg` or `/images/passport_invitation.jpeg`.
  static String get mediaOrigin {
    final value = apiBaseUrl;
    return value.endsWith('/api')
        ? value.substring(0, value.length - '/api'.length)
        : value;
  }

  /// Turns a possibly-relative media path from the API into a fully qualified
  /// URL the app can load with `Image.network`.
  static String resolveMedia(String path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    if (path.startsWith('/')) return '$mediaOrigin$path';
    return path;
  }

  /// How long network calls wait before falling back to bundled mock data.
  static const Duration requestTimeout = Duration(seconds: 8);

  /// A stable id for this install, used as the `reactor` on the memories feed.
  ///
  /// The same idea as the website's `getReactorId()`: reactions belong to a
  /// device, not to a login, because guests never sign in. It is generated
  /// once and kept, so a guest's own reaction still shows as theirs on the
  /// next launch.
  static String _reactorId = '';

  static String get reactorId => _reactorId;

  static Future<String> ensureReactorId() async {
    if (_reactorId.isNotEmpty) return _reactorId;
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(_reactorKey);
      if (saved != null && saved.trim().isNotEmpty) {
        _reactorId = saved.trim();
        return _reactorId;
      }
      _reactorId = 'r-${DateTime.now().millisecondsSinceEpoch}-'
          '${DateTime.now().microsecond.toRadixString(36)}';
      await prefs.setString(_reactorKey, _reactorId);
    } catch (_) {
      // Storage unavailable: reactions still register, they just will not be
      // recognised as this device's on the next launch.
      _reactorId = 'r-${DateTime.now().millisecondsSinceEpoch}';
    }
    return _reactorId;
  }

  static const String _reactorKey = 'wedding_reactor_id';
}
