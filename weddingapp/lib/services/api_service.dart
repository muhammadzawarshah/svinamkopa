import 'package:flutter/foundation.dart';
import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';
import '../config/guest_session.dart';
import '../data/mock_wedding_data.dart';
import '../models/feed_models.dart';
import '../models/wedding_models.dart';
import '../l10n/i18n.dart';

/// Result of an attempt to reach the backend. When [online] is false the
/// caller should fall back to bundled mock data so the app keeps working
/// offline / in APK demo mode.
class ApiResult<T> {
  const ApiResult.online(this.data) : online = true, error = null;
  const ApiResult.offline([this.error]) : online = false, data = null;

  final bool online;
  final T? data;
  final Object? error;
}

/// A wedding the app can join, as returned by the code lookup.
class GuestJoinException implements Exception {
  const GuestJoinException(this.message);
  final String message;
}

class WeddingLookup {
  const WeddingLookup({
    this.id = '',
    required this.slug,
    required this.name,
    required this.features,
  });

  final String id;
  final String slug;
  final String name;

  /// Which of the two products this wedding has paid for: `memories`,
  /// `website`, or both. The app hides what has not been bought.
  final List<String> features;
}

/// Outcome of a chatbot question. [answered] mirrors the backend's response;
/// when the FAQ has no match the question is queued to the organizer handoff.
class ChatbotReply {
  const ChatbotReply({required this.answered, required this.answer});

  final bool answered;
  final String answer;
}

/// Single client for the shared wedding platform backend (`apps/api`).
///
/// Holds the logged-in session (JWT + role) and exposes typed methods for the
/// mobile screens. Every read falls back to [MockWeddingData] if the network
/// is unavailable, so the UI never breaks when the server is down.
class ApiService {
  ApiService._({http.Client? client}) : _client = client ?? http.Client();

  /// A separate instance talking through [client], for tests.
  @visibleForTesting
  factory ApiService.forTesting(http.Client client) =>
      ApiService._(client: client);

  /// App-wide singleton.
  static final ApiService instance = ApiService._();

  final http.Client _client;

  String? _token;
  AdminUser? _currentUser;

  /// Picks up the session `main()` read off disk, so a guest who has already
  /// entered their code is logged in before the first screen is built.
  void restoreSession() {
    _token = GuestSession.token;
    _currentUser = GuestSession.user;
  }

  /// The JWT returned by the backend after a successful code login.
  String? get token => _token;

  /// The signed-in identity, or null before login.
  AdminUser? get currentUser => _currentUser;

  bool get isLoggedIn => _token != null;

  /// Signs this phone out of the wedding. Async now because the remembered
  /// session has to leave the disk too — a logout that only cleared memory
  /// would let the next launch walk straight back in.
  Future<void> logout() async {
    _token = null;
    _currentUser = null;
    await GuestSession.clear();
  }

  Uri _uri(String path) => Uri.parse('${AppConfig.apiBaseUrl}$path');

  Map<String, String> _headers({bool auth = false}) {
    return {
      'Content-Type': 'application/json',
      // Which wedding this request is about. Without it the backend falls back
      // to its default workspace, so every call carries it once the guest has
      // joined — reads and uploads alike.
      if (AppConfig.hasTenant) 'X-Tenant': AppConfig.tenantSlug,
      if (auth && _token != null) 'Authorization': 'Bearer $_token',
    };
  }

  /// Checks a wedding code before the app commits to it.
  ///
  /// Deliberately uses the strict `/site/lookup/<code>` route rather than
  /// sending the code as a header: the header route falls back to the default
  /// workspace for anything it does not recognise, which would quietly join a
  /// guest who mistyped their code to the wrong wedding.
  Future<WeddingLookup?> lookupWedding(String code) async {
    final slug = code.trim().toLowerCase();
    if (slug.isEmpty) return null;
    try {
      final response = await _client
          .get(_uri('/site/lookup/${Uri.encodeComponent(slug)}'))
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode != 200) return null;
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      final tenant = body['tenant'] as Map<String, dynamic>?;
      if (tenant == null) return null;
      return WeddingLookup(
        id: (tenant['id'] ?? '').toString(),
        slug: (tenant['slug'] ?? slug).toString(),
        name: (tenant['name'] ?? '').toString(),
        features: ((body['features'] as List<dynamic>?) ?? const <dynamic>[])
            .map((feature) => feature.toString())
            .toList(),
      );
    } catch (_) {
      _setOnline(false);
      return null;
    }
  }

  /// Resolves an invitation and authenticates against that wedding only.
  /// Failed attempts preserve the currently selected wedding and session.
  /// This guest flow never uses the legacy offline/demo login fallback.
  Future<AdminUser> joinGuestWedding(String weddingName, String code) async {
    final input = weddingName.trim();
    if (input.isEmpty || !RegExp(r'^\d{4}$').hasMatch(code)) {
      throw GuestJoinException(
        tr('Enter the wedding name and your 4-digit guest code.'),
      );
    }
    var wedding = await lookupWedding(input);
    // Display names normally map to the host's invitation slug.
    // A host-supplied unique ID also works, including collision suffixes.
    final slug = input
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
        .replaceAll(RegExp(r'^-+|-+$'), '');
    if (wedding == null &&
        AppConfig.backendOnline.value &&
        slug.isNotEmpty &&
        slug != input.toLowerCase()) {
      wedding = await lookupWedding(slug);
    }
    if (wedding == null) {
      throw GuestJoinException(
        AppConfig.backendOnline.value
            ? tr('Wedding not found. Check the name or ask your host for the unique wedding ID.')
            : tr('Cannot reach the server. Check your connection and try again.'),
      );
    }
    try {
      final response = await _client
          .post(
            _uri('/auth/code-login'),
            headers: {
              'Content-Type': 'application/json',
              'X-Tenant': wedding.slug,
            },
            body: jsonEncode({'code': code}),
          )
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode == 429) {
        throw GuestJoinException(
          tr('Too many attempts. Please wait and try again later.'),
        );
      }
      if (response.statusCode != 200 && response.statusCode != 201) {
        throw GuestJoinException(
          tr('That guest code does not match this wedding. Check with your host.'),
        );
      }
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      final userData = body['user'] as Map<String, dynamic>?;
      final token = body['accessToken'];
      if (userData == null ||
          userData['role'] != 'guest' ||
          token is! String ||
          token.isEmpty ||
          wedding.id.isEmpty ||
          userData['tenantId'] != wedding.id) {
        throw GuestJoinException(
          tr('Please use a guest invitation code for this wedding.'),
        );
      }
      final user = AdminUser.fromApi(userData, code: code);
      await AppConfig.setTenant(
        wedding.slug,
        name: wedding.name,
        features: wedding.features,
      );
      await GuestSession.save(user, token: token);
      _token = token;
      _currentUser = user;
      return user;
    } on GuestJoinException {
      rethrow;
    } catch (_) {
      _setOnline(false);
      throw GuestJoinException(
        tr('Cannot reach the server. Check your connection and try again.'),
      );
    }
  }

  /// Re-reads what the joined wedding has paid for, and caches it.
  ///
  /// Called on every launch: a package can lapse, or an organiser can add one,
  /// between one opening of the app and the next, and a guest staring at a
  /// "Gallery" tile that only ever errors is a support call.
  ///
  /// Returns false when the wedding is gone or suspended — the caller sends
  /// the guest back to the join screen rather than into a dead app.
  Future<bool> refreshEntitlement() async {
    if (!AppConfig.hasTenant) return false;
    try {
      final response = await _client
          .get(_uri('/site'), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode == 404) return false;
      if (response.statusCode != 200) return true;
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      final tenant = body['tenant'] as Map<String, dynamic>?;
      await AppConfig.setTenantFeatures(
        ((body['features'] as List<dynamic>?) ?? const <dynamic>[])
            .map((feature) => feature.toString())
            .toList(),
        name: tenant?['name']?.toString(),
      );
      return true;
    } catch (_) {
      // Offline: keep whatever was cached rather than hiding the whole app.
      _setOnline(false);
      return true;
    }
  }

  /// Records whether the backend was reachable on the most recent call so the
  /// UI can show an "offline / demo data" banner. Any HTTP response (even an
  /// error status) counts as reachable; only timeouts / socket errors are offline.
  void _setOnline(bool ok) {
    if (AppConfig.backendOnline.value != ok) AppConfig.backendOnline.value = ok;
  }

  /// Pings the backend (`GET /api/wedding`) to verify the configured URL is
  /// reachable. Used by the in-app "Test connection" button. Returns true when
  /// the server answers at all.
  Future<bool> healthCheck() async {
    try {
      final response = await _client
          .get(_uri('/wedding'), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      final ok = response.statusCode > 0;
      _setOnline(ok);
      return ok;
    } catch (_) {
      _setOnline(false);
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Auth
  // ---------------------------------------------------------------------------

  /// Logs in with a 4-digit access code via `POST /api/auth/code-login`.
  ///
  /// On success stores the JWT + role and returns the resolved [AdminUser].
  /// If the backend is unreachable, falls back to the local seeded codes so the
  /// app still opens; returns null only when the code is genuinely invalid.
  Future<AdminUser?> login(String code) async {
    try {
      final response = await _client
          .post(
            _uri('/auth/code-login'),
            headers: _headers(),
            body: jsonEncode({'code': code}),
          )
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);

      if (response.statusCode == 200 || response.statusCode == 201) {
        final body = jsonDecode(response.body) as Map<String, dynamic>;
        _token = body['accessToken'] as String?;
        final user = body['user'] as Map<String, dynamic>? ?? const {};
        _currentUser = AdminUser.fromApi(user, code: code);
        await GuestSession.save(_currentUser!, token: _token);
        return _currentUser;
      }
      // 401 etc. -> invalid code per the backend.
      return null;
    } catch (_) {
      // Network/timeout: fall back to offline seeded codes.
      _setOnline(false);
      return _offlineLogin(code);
    }
  }

  /// Opens the current wedding for a signed-in organiser or couple without a
  /// code: their platform session is exchanged for the login this account
  /// already has on the wedding (`POST /auth/site-session`, as the website
  /// does). Null when the account has no login there or the server is out of
  /// reach — the caller then falls back to the code screen.
  Future<AdminUser?> siteSession(String platformToken) async {
    try {
      final response = await _client
          .post(
            _uri('/auth/site-session'),
            headers: {
              ..._headers(),
              'Authorization': 'Bearer $platformToken',
            },
          )
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode != 200 && response.statusCode != 201) {
        return null;
      }
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      final token = body['accessToken'] as String?;
      if (token == null || token.isEmpty) return null;
      _token = token;
      final user = body['user'] as Map<String, dynamic>? ?? const {};
      _currentUser = AdminUser.fromApi(user, code: '');
      await GuestSession.save(_currentUser!, token: _token);
      return _currentUser;
    } catch (_) {
      return null;
    }
  }

  Future<AdminUser?> _offlineLogin(String code) async {
    if (code == MockWeddingData.guestCode) {
      _currentUser = const AdminUser(
        name: 'Wedding Guest',
        role: UserRole.guest,
        code: '1234',
      );
      await GuestSession.save(_currentUser!);
      return _currentUser;
    }
    final admin = MockWeddingData.adminByCode(code);
    if (admin != null) {
      _currentUser = admin;
      await GuestSession.save(admin);
    }
    return admin;
  }

  // ---------------------------------------------------------------------------
  // Wedding content (read, with mock fallback)
  // ---------------------------------------------------------------------------

  Future<List<T>> _getList<T>(
    String path,
    T Function(Map<String, dynamic>) parse,
    List<T> fallback,
  ) async {
    try {
      final response = await _client
          .get(_uri(path), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode != 200) return fallback;
      final decoded = jsonDecode(response.body);
      if (decoded is! List) return fallback;
      return decoded
          .whereType<Map<String, dynamic>>()
          .map(parse)
          .toList(growable: false);
    } catch (_) {
      _setOnline(false);
      return fallback;
    }
  }

  /// Fetches the wedding overview (names, venue, map/stream/gift links) from
  /// `GET /api/wedding`. Falls back to bundled defaults when offline.
  Future<WeddingOverview> fetchOverview() async {
    try {
      final response = await _client
          .get(_uri('/wedding'), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode != 200) return WeddingOverview.fallback;
      final decoded = jsonDecode(response.body);
      if (decoded is! Map<String, dynamic>) return WeddingOverview.fallback;
      return WeddingOverview.fromApi(decoded);
    } catch (_) {
      _setOnline(false);
      return WeddingOverview.fallback;
    }
  }

  Future<List<WeddingEvent>> fetchEvents() =>
      _getList('/wedding/events', WeddingEvent.fromApi, const <WeddingEvent>[]);

  Future<List<FamilyMember>> fetchFamily() =>
      _getList('/wedding/family', FamilyMember.fromApi, const <FamilyMember>[]);

  Future<List<PaymentMethod>> fetchPaymentMethods() => _getList(
    '/wedding/payment-methods',
    PaymentMethod.fromApi,
    const <PaymentMethod>[],
  );

  /// Fetches official wedding gallery items from `GET /api/wedding/gallery`.
  Future<List<GalleryItem>> fetchGallery() =>
      _getList('/wedding/gallery', GalleryItem.fromApi, const <GalleryItem>[]);

  // ---------------------------------------------------------------------------
  // Admin Content Management (Full CRUD)
  // ---------------------------------------------------------------------------

  /// Updates top-level wedding settings (names, date, venue, URLs, stream status)
  /// via `PUT /api/admin/wedding`.
  Future<bool> updateWeddingSettings(Map<String, dynamic> dto) async {
    if (_token == null) return false;
    try {
      final response = await _client
          .put(
            _uri('/admin/wedding'),
            headers: _headers(auth: true),
            body: jsonEncode(dto),
          )
          .timeout(AppConfig.requestTimeout);
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  /// Event management CRUD
  Future<bool> createEvent(Map<String, dynamic> dto) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .post(
            _uri('/admin/events'),
            headers: _headers(auth: true),
            body: jsonEncode(dto),
          )
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  Future<bool> updateEvent(String id, Map<String, dynamic> dto) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .patch(
            _uri('/admin/events/$id'),
            headers: _headers(auth: true),
            body: jsonEncode(dto),
          )
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  Future<bool> deleteEvent(String id) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .delete(_uri('/admin/events/$id'), headers: _headers(auth: true))
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  /// Family management CRUD
  Future<bool> createFamily(Map<String, dynamic> dto) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .post(
            _uri('/admin/family'),
            headers: _headers(auth: true),
            body: jsonEncode(dto),
          )
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  Future<bool> updateFamily(String id, Map<String, dynamic> dto) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .patch(
            _uri('/admin/family/$id'),
            headers: _headers(auth: true),
            body: jsonEncode(dto),
          )
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  Future<bool> deleteFamily(String id) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .delete(_uri('/admin/family/$id'), headers: _headers(auth: true))
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  /// Gallery management CRUD
  Future<bool> createGallery(Map<String, dynamic> dto) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .post(
            _uri('/admin/gallery'),
            headers: _headers(auth: true),
            body: jsonEncode(dto),
          )
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  Future<bool> deleteGallery(String id) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .delete(_uri('/admin/gallery/$id'), headers: _headers(auth: true))
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  /// Access Codes management (`GET/POST/DELETE /api/access-codes`)
  Future<List<AccessCodeItem>> fetchAccessCodes() => _getList(
    '/access-codes',
    AccessCodeItem.fromApi,
    const <AccessCodeItem>[],
  );

  Future<bool> createAccessCode(Map<String, dynamic> dto) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .post(
            _uri('/access-codes'),
            headers: _headers(auth: true),
            body: jsonEncode(dto),
          )
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  Future<bool> deleteAccessCode(String id) async {
    if (_token == null) return false;
    try {
      final res = await _client
          .delete(_uri('/access-codes/$id'), headers: _headers(auth: true))
          .timeout(AppConfig.requestTimeout);
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  /// Fetches the home hero carousel slides (managed by admins) and returns
  /// resolved image URLs. Returns an empty list on failure so the caller can
  /// fall back to bundled asset images.
  Future<List<String>> fetchCarousel() async {
    try {
      final response = await _client
          .get(_uri('/wedding/carousel'), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode != 200) return const [];
      final decoded = jsonDecode(response.body);
      if (decoded is! List) return const [];
      return decoded
          .whereType<Map<String, dynamic>>()
          .map(
            (row) => AppConfig.resolveMedia(row['imageUrl'] as String? ?? ''),
          )
          .where((url) => url.isNotEmpty)
          .toList(growable: false);
    } catch (_) {
      _setOnline(false);
      return const [];
    }
  }

  // ---------------------------------------------------------------------------
  // Carousel management (admin)
  // ---------------------------------------------------------------------------

  /// Full carousel slides (with ids) for the admin manager.
  Future<List<CarouselSlide>> fetchCarouselSlides() async {
    try {
      final response = await _client
          .get(_uri('/wedding/carousel'), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      if (response.statusCode != 200) return const [];
      final decoded = jsonDecode(response.body);
      if (decoded is! List) return const [];
      return decoded
          .whereType<Map<String, dynamic>>()
          .map(CarouselSlide.fromApi)
          .toList(growable: false);
    } catch (_) {
      return const [];
    }
  }

  /// Uploads an image/video file to `POST /api/admin/media` (admin only) and
  /// returns the stored URL, or null on failure.
  Future<String?> uploadMedia(String filePath) async {
    if (_token == null) return null;
    try {
      final request = http.MultipartRequest('POST', _uri('/admin/media'))
        ..headers['Authorization'] = 'Bearer $_token'
        ..files.add(await http.MultipartFile.fromPath('file', filePath));
      final streamed = await request.send().timeout(
        const Duration(seconds: 60),
      );
      final response = await http.Response.fromStream(streamed);
      if (response.statusCode != 200 && response.statusCode != 201) return null;
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      return body['url'] as String?;
    } catch (_) {
      return null;
    }
  }

  /// Adds a carousel slide via `POST /api/admin/carousel` (admin only).
  Future<bool> createCarouselSlide({
    required String imageUrl,
    String caption = '',
    int sortOrder = 0,
  }) async {
    if (_token == null) return false;
    try {
      final response = await _client
          .post(
            _uri('/admin/carousel'),
            headers: _headers(auth: true),
            body: jsonEncode({
              'imageUrl': imageUrl,
              'caption': caption,
              'sortOrder': sortOrder,
            }),
          )
          .timeout(AppConfig.requestTimeout);
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  /// Deletes a carousel slide via `DELETE /api/admin/carousel/:id` (admin only).
  Future<bool> deleteCarouselSlide(String id) async {
    if (_token == null) return false;
    try {
      final response = await _client
          .delete(_uri('/admin/carousel/$id'), headers: _headers(auth: true))
          .timeout(AppConfig.requestTimeout);
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Guest memory uploads
  // ---------------------------------------------------------------------------

  /// Uploads a guest's actual photo/video to the public
  /// `POST /api/uploads/file` endpoint so an admin can preview it before
  /// approving. Returns `{ url, size, fileName }` or null on failure.
  Future<({String url, int size, String fileName})?> uploadGuestMedia(
    String filePath,
  ) async {
    try {
      // The tenant header, so the file is stored and counted against this
      // wedding rather than the default workspace.
      final request = http.MultipartRequest('POST', _uri('/uploads/file'))
        ..headers.addAll(_headers()..remove('Content-Type'))
        ..files.add(await http.MultipartFile.fromPath('file', filePath));
      final streamed = await request.send().timeout(
        const Duration(seconds: 90),
      );
      final response = await http.Response.fromStream(streamed);
      if (response.statusCode != 200 && response.statusCode != 201) return null;
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      final url = body['url'] as String?;
      if (url == null) return null;
      return (
        url: url,
        size: (body['size'] as num?)?.toInt() ?? 0,
        fileName: body['fileName'] as String? ?? 'upload',
      );
    } catch (_) {
      return null;
    }
  }

  /// Submits a memory for moderation via `POST /api/uploads`.
  /// Returns the created upload's id on success, or null on failure.
  Future<String?> createUpload({
    required String guestName,
    required String caption,
    required String fileName,
    required String mediaType, // 'Photo' | 'Video'
    int fileSizeBytes = 0,
    String? fileUrl,
  }) async {
    final body = <String, dynamic>{
      'guestName': guestName,
      'caption': caption,
      'fileName': fileName,
      'mediaType': mediaType.toLowerCase(),
      'fileSizeBytes': fileSizeBytes,
    };
    if (fileUrl != null) body['fileUrl'] = fileUrl;
    try {
      final response = await _client
          .post(
            _uri('/uploads'),
            headers: _headers(auth: true),
            body: jsonEncode(body),
          )
          .timeout(AppConfig.requestTimeout);
      if (response.statusCode != 200 && response.statusCode != 201) return null;
      final decoded = jsonDecode(response.body);
      return decoded is Map<String, dynamic> ? decoded['id']?.toString() : null;
    } catch (_) {
      return null;
    }
  }

  /// Approved guest memories shown to everyone (`GET /api/uploads/approved`).
  /// Approved memories for one event — `GET /api/uploads/approved?eventId=`.
  Future<List<GuestUpload>> fetchApprovedForEvent(String eventId) async {
    try {
      final uri = Uri.parse(
        '${AppConfig.apiBaseUrl}/uploads/approved',
      ).replace(queryParameters: {'eventId': eventId, 'limit': '200'});
      final response = await _client
          .get(uri, headers: _headers())
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode != 200) return const [];
      final body = jsonDecode(response.body);
      final rows = body is List
          ? body
          : (body is Map<String, dynamic> ? body['uploads'] as List? : null) ??
                const [];
      return rows
          .whereType<Map<String, dynamic>>()
          .map(GuestUpload.fromApi)
          .where((upload) => upload.hasMedia)
          .toList();
    } catch (_) {
      _setOnline(false);
      return const [];
    }
  }

  Future<List<GuestUpload>> fetchApprovedUploads() async {
    try {
      final response = await _client
          .get(_uri('/uploads/approved'), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      if (response.statusCode != 200) return const [];
      final decoded = jsonDecode(response.body);
      if (decoded is! List) return const [];
      return decoded
          .whereType<Map<String, dynamic>>()
          .map(GuestUpload.fromApi)
          .toList(growable: false);
    } catch (_) {
      return const [];
    }
  }

  /// Status of a single upload (`GET /api/uploads/:id`) so an uploader can see
  /// whether their own pending memory was approved or rejected.
  Future<GuestUpload?> fetchUploadById(String id) async {
    try {
      final response = await _client
          .get(_uri('/uploads/$id'), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      if (response.statusCode != 200) return null;
      final decoded = jsonDecode(response.body);
      if (decoded is! Map<String, dynamic>) return null;
      return GuestUpload.fromApi(decoded);
    } catch (_) {
      return null;
    }
  }

  /// All guest uploads from the shared backend (`GET /api/uploads`), newest
  /// first — what the admin moderates. Returns null on network failure so the
  /// caller can fall back to the local in-session list.
  Future<List<GuestUpload>?> fetchUploads() async {
    try {
      final response = await _client
          .get(_uri('/uploads'), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      if (response.statusCode != 200) return null;
      final decoded = jsonDecode(response.body);
      if (decoded is! List) return null;
      return decoded
          .whereType<Map<String, dynamic>>()
          .map(GuestUpload.fromApi)
          .toList(growable: false);
    } catch (_) {
      return null;
    }
  }

  /// Approves/rejects an upload via `PATCH /api/uploads/:id/moderate` so the
  /// decision is shared with every admin and device.
  Future<bool> moderateUpload({
    required String id,
    required UploadStatus status,
    required String moderatedBy,
  }) async {
    try {
      final response = await _client
          .patch(
            _uri('/uploads/$id/moderate'),
            headers: _headers(auth: true),
            body: jsonEncode({
              'status': status == UploadStatus.approved
                  ? 'approved'
                  : 'rejected',
              'moderatedBy': moderatedBy,
            }),
          )
          .timeout(AppConfig.requestTimeout);
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Chatbot
  // ---------------------------------------------------------------------------

  /// Asks the shared FAQ assistant via `POST /api/chatbot/ask`.
  /// Unanswered questions are queued to the organizer handoff on the backend.
  /// Returns null on network failure so the caller can use the local FAQ.
  // ---------------------------------------------------------------------------
  // Memories feed
  // ---------------------------------------------------------------------------

  /// The grouped memories feed — `GET /api/uploads/feed`.
  ///
  /// The same endpoint the website's feed reads, so what one guest sent in one
  /// go is one post on both. Returns null when the call fails, which is not
  /// the same as an empty feed: one is our fault and the screen has to say so,
  /// the other is a wedding whose guests have not posted yet.
  Future<FeedResponse?> fetchFeed({
    String event = 'all',
    int limit = 12,
    int offset = 0,
  }) async {
    final reactor = await AppConfig.ensureReactorId();
    try {
      final uri = Uri.parse('${AppConfig.apiBaseUrl}/uploads/feed').replace(
        queryParameters: {
          'event': event,
          'limit': '$limit',
          'offset': '$offset',
          'reactor': reactor,
        },
      );
      final response = await _client
          .get(uri, headers: _headers())
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode != 200) return null;
      return FeedResponse.fromApi(
        jsonDecode(response.body) as Map<String, dynamic>,
      );
    } catch (_) {
      _setOnline(false);
      return null;
    }
  }

  /// The Story stream — `GET /api/uploads/stories`.
  ///
  /// Deliberately separate from the post feed, as it is on the server: an
  /// explicit Story and any video go through the same moderation queue and
  /// appear here only once approved.
  Future<List<GuestUpload>> fetchStories({int limit = 24}) async {
    try {
      final uri = Uri.parse(
        '${AppConfig.apiBaseUrl}/uploads/stories',
      ).replace(queryParameters: {'limit': '$limit'});
      final response = await _client
          .get(uri, headers: _headers())
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode != 200) return const [];
      final body = jsonDecode(response.body);
      final rows = body is List
          ? body
          : (body is Map<String, dynamic> ? body['stories'] as List? : null) ??
                const [];
      return rows
          .whereType<Map<String, dynamic>>()
          .map(GuestUpload.fromApi)
          .where((upload) => upload.hasMedia)
          .toList();
    } catch (_) {
      _setOnline(false);
      return const [];
    }
  }

  /// Adds or clears this device's reaction to a post.
  ///
  /// Addressed to the post's first memory, as the website addresses it: a
  /// reaction belongs to the submission, and that memory's id is the post's.
  Future<bool> reactToPost(String memoryId, String emoji) async {
    final reactor = await AppConfig.ensureReactorId();
    try {
      final response = await _client
          .post(
            _uri('/uploads/$memoryId/reactions'),
            headers: _headers(),
            body: jsonEncode({'emoji': emoji, 'reactorId': reactor}),
          )
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (_) {
      _setOnline(false);
      return false;
    }
  }

  /// Reports a post (or one of its comments) to the couple's admin inbox.
  Future<bool> reportPost({
    required String postId,
    required String reason,
    String? commentId,
    String? reporterName,
  }) async {
    try {
      final response = await _client
          .post(
            _uri('/uploads/$postId/report'),
            headers: _headers(),
            body: jsonEncode({
              'reason': reason,
              'commentId': ?commentId,
              'reporterName': ?reporterName,
            }),
          )
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (_) {
      _setOnline(false);
      return false;
    }
  }

  /// Posts a comment against the grouped post id.
  Future<FeedComment?> commentOnPost({
    required String postId,
    required String guestName,
    required String body,
  }) async {
    final reactor = await AppConfig.ensureReactorId();
    try {
      final response = await _client
          .post(
            _uri('/uploads/$postId/comments'),
            headers: _headers(),
            body: jsonEncode({
              'guestName': guestName,
              'body': body,
              'reactorId': reactor,
            }),
          )
          .timeout(AppConfig.requestTimeout);
      _setOnline(true);
      if (response.statusCode != 200 && response.statusCode != 201) return null;
      return FeedComment.fromApi(
        jsonDecode(response.body) as Map<String, dynamic>,
      );
    } catch (_) {
      _setOnline(false);
      return null;
    }
  }

  Future<ChatbotReply?> askChatbot(
    String question, {
    String askedBy = 'Guest',
  }) async {
    try {
      final response = await _client
          .post(
            _uri('/chatbot/ask'),
            headers: _headers(auth: true),
            body: jsonEncode({'question': question, 'askedBy': askedBy}),
          )
          .timeout(AppConfig.requestTimeout);
      if (response.statusCode != 200 && response.statusCode != 201) return null;
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      return ChatbotReply(
        answered: body['answered'] as bool? ?? false,
        answer: body['answer'] as String? ?? '',
      );
    } catch (_) {
      return null;
    }
  }

  /// Unanswered/answered guest questions sent to the organizer queue
  /// (`GET /api/chatbot/handoffs`). Returns null on failure for local fallback.
  Future<List<SupportQuestion>?> fetchHandoffs() async {
    try {
      final response = await _client
          .get(_uri('/chatbot/handoffs'), headers: _headers())
          .timeout(AppConfig.requestTimeout);
      if (response.statusCode != 200) return null;
      final decoded = jsonDecode(response.body);
      if (decoded is! List) return null;
      return decoded
          .whereType<Map<String, dynamic>>()
          .map(SupportQuestion.fromApi)
          .toList(growable: false);
    } catch (_) {
      return null;
    }
  }

  /// Posts an admin reply via `PATCH /api/chatbot/handoffs/:id/answer` so the
  /// answer is stored centrally for every admin to see.
  Future<bool> answerHandoff({
    required String id,
    required String answer,
    required String answeredBy,
  }) async {
    try {
      final response = await _client
          .patch(
            _uri('/chatbot/handoffs/$id/answer'),
            headers: _headers(auth: true),
            body: jsonEncode({'answer': answer, 'answeredBy': answeredBy}),
          )
          .timeout(AppConfig.requestTimeout);
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (_) {
      return false;
    }
  }
}
