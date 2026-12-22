import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Who is signed in to Wedding Studio on this phone.
///
/// This is the *customer's* account — the couple or the organiser who buys a
/// package — and has nothing to do with the four-digit guest code a wedding's
/// visitors log in with. The two live side by side on purpose: one phone can
/// be both the couple's own account and, after they join with their code, the
/// wedding app their guests see.
///
/// The token is kept in shared_preferences, the same store the backend URL and
/// the joined wedding use. That is the platform keystore on Android and the
/// keychain-backed store on iOS; it is not encrypted by us, which is why the
/// token is short-lived on the server rather than trusted forever here.
class StudioSession {
  StudioSession._();

  static const _tokenKey = 'studio_token';
  static const _userKey = 'studio_user';

  static String? _token;
  static StudioUser? _user;

  /// Changes whenever the account signs in or out, so a screen that is already
  /// built can react rather than showing a stale header.
  static final ValueNotifier<StudioUser?> account = ValueNotifier<StudioUser?>(null);

  static String? get token => _token;

  static StudioUser? get user => _user;

  static bool get isSignedIn => (_token ?? '').isNotEmpty;

  /// Reads the stored session. Called once from `main()` before the first
  /// frame, so the splash already knows which screen to open.
  static Future<void> init() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final token = prefs.getString(_tokenKey);
      if (token == null || token.trim().isEmpty) return;
      _token = token;
      final raw = prefs.getString(_userKey);
      if (raw != null && raw.isNotEmpty) {
        _user = StudioUser.fromJson(jsonDecode(raw) as Map<String, dynamic>);
        account.value = _user;
      }
    } catch (_) {
      // Storage unavailable: the customer signs in again, nothing breaks.
    }
  }

  static Future<void> save(String token, StudioUser user) async {
    _token = token;
    _user = user;
    account.value = user;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_tokenKey, token);
      await prefs.setString(_userKey, jsonEncode(user.toJson()));
    } catch (_) {
      // Best-effort persistence; this session is already usable.
    }
  }

  /// Updates the cached identity without touching the token — used after a
  /// `/me` refresh, where the workspace may have been named or renamed.
  static Future<void> updateUser(StudioUser user) async {
    if (_token == null) return;
    await save(_token!, user);
  }

  static Future<void> clear() async {
    _token = null;
    _user = null;
    account.value = null;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_tokenKey);
      await prefs.remove(_userKey);
    } catch (_) {}
  }
}

/// The signed-in customer, as the app needs to remember them between launches.
class StudioUser {
  const StudioUser({
    required this.id,
    required this.email,
    required this.fullName,
    required this.role,
    this.tenantId,
    this.tenantName,
    this.tenantSlug,
    this.organizationName,
    this.jobRole,
  });

  final String id;
  final String email;
  final String fullName;

  /// `owner`, `organizer_owner`, `organizer_staff`, `client` or
  /// `platform_super_admin` — the platform roles, not a wedding's own.
  final String role;

  /// The one workspace this account lands in. An organiser has none: their
  /// weddings are created and billed one at a time.
  final String? tenantId;
  final String? tenantName;
  final String? tenantSlug;
  final String? organizationName;

  /// A team member's job (`wedding_planner`, `wedding_photographer`… or their
  /// own words), shown as their role on the profile like the website does.
  final String? jobRole;

  bool get isOrganizer => role == 'organizer_owner' || role == 'organizer_staff';

  StudioUser copyWith({
    String? tenantId,
    String? tenantName,
    String? tenantSlug,
    String? organizationName,
  }) {
    return StudioUser(
      id: id,
      email: email,
      fullName: fullName,
      role: role,
      tenantId: tenantId ?? this.tenantId,
      tenantName: tenantName ?? this.tenantName,
      tenantSlug: tenantSlug ?? this.tenantSlug,
      organizationName: organizationName ?? this.organizationName,
      jobRole: jobRole,
    );
  }

  factory StudioUser.fromJson(Map<String, dynamic> json) => StudioUser(
    id: (json['id'] ?? '').toString(),
    email: (json['email'] ?? '').toString(),
    fullName: (json['fullName'] ?? '').toString(),
    role: (json['role'] ?? 'owner').toString(),
    tenantId: json['tenantId']?.toString(),
    tenantName: json['tenantName']?.toString(),
    tenantSlug: json['tenantSlug']?.toString(),
    organizationName: json['organizationName']?.toString(),
    jobRole: json['jobRole']?.toString(),
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'email': email,
    'fullName': fullName,
    'role': role,
    'tenantId': tenantId,
    'tenantName': tenantName,
    'tenantSlug': tenantSlug,
    'organizationName': organizationName,
    'jobRole': jobRole,
  };
}
