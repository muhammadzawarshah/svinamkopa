import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../models/wedding_models.dart';

/// Who is logged in to *this wedding* on this phone.
///
/// The four-digit code on the invitation, kept between launches. Without this
/// the code lived only in [ApiService]'s memory, so every cold start threw a
/// guest back to the login screen and asked for it again — a wedding app that
/// demands a password each time it is opened, while the same guest on the
/// website is asked once and remembered by a cookie. This is that cookie.
///
/// Deliberately separate from [StudioSession]: that is the customer's account
/// for buying a package, this is a guest's pass into one couple's wedding. One
/// phone can hold both, and signing out of either must not touch the other.
class GuestSession {
  GuestSession._();

  static const _tokenKey = 'guest_token';
  static const _userKey = 'guest_user';

  static String? _token;
  static AdminUser? _user;

  /// The JWT from `POST /api/auth/code-login`, or null when the guest got in
  /// against the offline seeded codes and there is no server token to keep.
  static String? get token => _token;

  static AdminUser? get user => _user;

  /// Whether this phone is already through the code screen.
  static bool get isActive => _user != null;

  /// Reads the stored session. Called once from `main()` before the first
  /// frame, so the splash already knows whether to ask for the code.
  static Future<void> init() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_userKey);
      if (raw == null || raw.isEmpty) return;
      _user = AdminUser.fromJson(jsonDecode(raw) as Map<String, dynamic>);
      _token = prefs.getString(_tokenKey);
    } catch (_) {
      // Storage unavailable: the guest enters the code again, nothing breaks.
    }
  }

  static Future<void> save(AdminUser user, {String? token}) async {
    _user = user;
    _token = token;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_userKey, jsonEncode(user.toJson()));
      if (token != null && token.isNotEmpty) {
        await prefs.setString(_tokenKey, token);
      } else {
        await prefs.remove(_tokenKey);
      }
    } catch (_) {
      // Best-effort persistence; this session is already usable.
    }
  }

  static Future<void> clear() async {
    _token = null;
    _user = null;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_tokenKey);
      await prefs.remove(_userKey);
    } catch (_) {}
  }
}
