import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:flutter/foundation.dart';

import '../models/team_chat_models.dart';
import 'team_chat_api.dart';

import '../config/app_config.dart';
import '../config/studio_session.dart';
import '../l10n/i18n.dart';

/// The Wedding Studio storefront's client: packages, accounts and payments.
///
/// Deliberately a second client alongside [ApiService]. That one talks to one
/// *wedding* — it sends `X-Tenant` on every call and falls back to bundled
/// demo content when the server is down. These routes are about *who owns a
/// wedding and what they paid for*: they are never tenant-scoped, and none of
/// them may be answered from cached data, because a package the server has not
/// confirmed is not a package.
///
/// Mirrors `web/src/lib/platform-api.ts` endpoint for endpoint, so the app and
/// the website cannot drift into selling two different things.
class PlatformApi implements TeamChatApi, TeamTaskApi {
  PlatformApi._({http.Client? client}) : _client = client ?? http.Client();

  @visibleForTesting
  factory PlatformApi.forTesting(http.Client client) =>
      PlatformApi._(client: client);

  static final PlatformApi instance = PlatformApi._();

  final http.Client _client;

  Uri _uri(String path) => Uri.parse('${AppConfig.apiBaseUrl}$path');

  Map<String, String> _headers({bool auth = true}) => {
    'Content-Type': 'application/json',
    if (auth && StudioSession.token != null)
      'Authorization': 'Bearer ${StudioSession.token}',
  };

  /// One request shape for every call.
  ///
  /// A 401 clears the stored session on the spot: a revoked or expired token
  /// left in place would leave the app signed in to an account the server no
  /// longer accepts, failing every action with an unexplained error.
  Future<dynamic> _send(
    String method,
    String path, {
    Object? body,
    bool auth = true,
  }) async {
    final uri = _uri(path);
    final headers = _headers(auth: auth);
    final payload = body == null ? null : jsonEncode(body);

    late final http.Response response;
    try {
      response = await switch (method) {
        'POST' => _client.post(uri, headers: headers, body: payload),
        'PATCH' => _client.patch(uri, headers: headers, body: payload),
        'PUT' => _client.put(uri, headers: headers, body: payload),
        'DELETE' => _client.delete(uri, headers: headers, body: payload),
        _ => _client.get(uri, headers: headers),
      }.timeout(AppConfig.requestTimeout);
    } on TimeoutException {
      AppConfig.backendOnline.value = false;
      throw StudioException(
        tr('The server is taking too long to answer. Check your connection.'),
      );
    } catch (_) {
      AppConfig.backendOnline.value = false;
      throw StudioException(
        tr('Cannot reach the server. Check your connection and try again.'),
      );
    }

    AppConfig.backendOnline.value = true;

    if (response.statusCode == 401 &&
        auth &&
        headers['Authorization'] == 'Bearer ${StudioSession.token}') {
      await StudioSession.clear();
    }
    if (response.statusCode >= 400) {
      throw StudioException(
        _messageFrom(response),
        statusCode: response.statusCode,
      );
    }
    if (response.body.isEmpty) return null;
    return jsonDecode(response.body);
  }

  Future<List<Map<String, dynamic>>> organizerPackages() async =>
      (await _send('GET', '/organizer-packages', auth: false) as List)
          .map((row) => Map<String, dynamic>.from(row as Map))
          .toList();

  /// Authenticated workspace calls share expiry, errors and timeout handling.
  Future<dynamic> workspace(String method, String path, {Object? body}) =>
      _send(method, path, body: body);

  Future<void> changeWorkspacePassword(String current, String next) async {
    final response = await _send(
      'POST',
      '/platform/auth/change-password',
      body: {'currentPassword': current, 'newPassword': next},
    );
    await _adopt(Map<String, dynamic>.from(response as Map));
  }

  Future<dynamic> uploadWorkspaceImage(
    String path,
    List<int> bytes,
    String filename,
  ) async {
    if (bytes.length > 5 * 1024 * 1024) {
      throw StudioException(tr('Choose an image under 5 MB.'));
    }
    final extension = filename.split('.').last.toLowerCase();
    final mime = extension == 'png'
        ? 'png'
        : extension == 'webp'
        ? 'webp'
        : 'jpeg';
    final request = http.MultipartRequest('POST', _uri(path));
    request.headers.addAll(_headers()..remove('Content-Type'));
    request.files.add(
      http.MultipartFile.fromBytes(
        'file',
        bytes,
        filename: filename,
        contentType: http.MediaType('image', mime),
      ),
    );
    final response = await http.Response.fromStream(
      await _client.send(request).timeout(AppConfig.requestTimeout),
    );
    if (response.statusCode == 401 &&
        request.headers['Authorization'] == 'Bearer ${StudioSession.token}') {
      await StudioSession.clear();
    }
    if (response.statusCode >= 400) {
      throw StudioException(
        _messageFrom(response),
        statusCode: response.statusCode,
      );
    }
    return jsonDecode(response.body);
  }

  Future<void> uploadWorkspaceDocument(
    String tenantId,
    List<int> bytes,
    String name,
    Map<String, String> metadata,
  ) async {
    if (bytes.isEmpty || bytes.length > 10 * 1024 * 1024) {
      throw StudioException(tr('Choose a PDF, PNG or JPEG under 10 MB.'));
    }
    final mime =
        bytes.length >= 5 &&
            ascii.decode(bytes.take(5).toList(), allowInvalid: true) == '%PDF-'
        ? 'application/pdf'
        : bytes.length >= 8 && bytes[0] == 137 && bytes[1] == 80
        ? 'image/png'
        : bytes.length >= 3 && bytes[0] == 255 && bytes[1] == 216
        ? 'image/jpeg'
        : null;
    if (mime == null) throw StudioException(tr('Choose a PDF, PNG or JPEG.'));
    final request = http.MultipartRequest(
      'POST',
      _uri('/platform/planning/files/upload'),
    );
    request.headers.addAll(_headers()..remove('Content-Type'));
    request.fields.addAll({'tenantId': tenantId, ...metadata});
    request.files.add(
      http.MultipartFile.fromBytes(
        'file',
        bytes,
        filename: name,
        contentType: http.MediaType.parse(mime),
      ),
    );
    final response = await http.Response.fromStream(
      await _client.send(request).timeout(AppConfig.requestTimeout),
    );
    if (response.statusCode == 401 &&
        request.headers['Authorization'] == 'Bearer ${StudioSession.token}') {
      await StudioSession.clear();
    }
    if (response.statusCode >= 400) {
      throw StudioException(
        _messageFrom(response),
        statusCode: response.statusCode,
      );
    }
  }

  Future<({Uint8List bytes, String name, String mime})>
  downloadWorkspaceDocument(String id) async {
    final headers = _headers();
    final response = await _client
        .get(
          _uri('/platform/planning/files/${Uri.encodeComponent(id)}/download'),
          headers: headers,
        )
        .timeout(AppConfig.requestTimeout);
    if (response.statusCode == 401 &&
        headers['Authorization'] == 'Bearer ${StudioSession.token}') {
      await StudioSession.clear();
    }
    if (response.statusCode >= 400) {
      throw StudioException(
        _messageFrom(response),
        statusCode: response.statusCode,
      );
    }
    final disposition = response.headers['content-disposition'] ?? '';
    final name =
        RegExp(r'filename="([^"]+)"').firstMatch(disposition)?.group(1) ??
        'wedding-document';
    return (
      bytes: response.bodyBytes,
      name: name.replaceAll(RegExp(r'[^a-zA-Z0-9._ -]'), '_'),
      mime: response.headers['content-type'] ?? 'application/octet-stream',
    );
  }

  /// Nest reports validation failures as a list of messages; the first one is
  /// the one worth putting in front of somebody.
  String _messageFrom(http.Response response) {
    try {
      final body = jsonDecode(response.body);
      if (body is Map<String, dynamic>) {
        final message = body['message'];
        if (message is List && message.isNotEmpty) {
          return message.first.toString();
        }
        if (message is String && message.isNotEmpty) return message;
      }
    } catch (_) {
      // Not JSON — fall through to the generic wording.
    }
    return tr('Something went wrong. Please try again.');
  }

  Future<Map<String, dynamic>> storage(String tenantId) async =>
      await _send(
            'GET',
            '/platform/customer-data/${Uri.encodeComponent(tenantId)}',
          )
          as Map<String, dynamic>;
  Future<Uri> weddingDownload(String tenantId) async {
    final result =
        await _send(
              'POST',
              '/platform/customer-data/${Uri.encodeComponent(tenantId)}/download-link',
            )
            as Map<String, dynamic>;
    return _uri(result['path'] as String);
  }

  Future<Map<String, dynamic>> weddingDateAlerts() async =>
      await _send('GET', '/platform/customer-data/admin/alerts')
          as Map<String, dynamic>;
  Future<void> readWeddingDateAlert(String id) async {
    await _send(
      'PATCH',
      '/platform/customer-data/admin/alerts/${Uri.encodeComponent(id)}/read',
    );
  }

  Future<List<Plan>> adminPlans() async =>
      (await _send('GET', '/plans/all') as List<dynamic>)
          .map((p) => Plan.fromJson(p as Map<String, dynamic>))
          .toList();
  Future<void> updateStorage(String id, int? bytes, int? trialBytes) async {
    await _send(
      'PATCH',
      '/plans/${Uri.encodeComponent(id)}',
      body: {'storageLimitBytes': bytes, 'trialStorageLimitBytes': trialBytes},
    );
  }

  // --- the shop window ------------------------------------------------------

  /// The packages on sale, priced by the server.
  ///
  /// Never hardcoded here for the same reason the website does not hardcode
  /// them: the platform owner changes these rates without a deploy, and a
  /// price baked into an installed app would keep quoting the old one long
  /// after it stopped being true.
  Future<List<Plan>> plans() async {
    final data = await _send('GET', '/plans', auth: false) as List<dynamic>;
    return data
        .map((row) => Plan.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  /// Which payment buttons to offer — a deployment with no Stripe keys must
  /// not show a card button that can only fail.
  Future<PaymentProviders> paymentProviders() async {
    final data =
        await _send('GET', '/billing/providers', auth: false)
            as Map<String, dynamic>;
    return PaymentProviders(
      stripe: data['stripe'] == true,
      paypal: data['paypal'] == true,
    );
  }

  /// The platform owner's replacements for the storefront photographs. The
  /// bundled copies stand in for anything they have not replaced.
  Future<Map<String, String>> marketingImages() async {
    try {
      final data = await _send(
        'GET',
        '/platform/marketing/images',
        auth: false,
      );
      if (data is! Map<String, dynamic>) return const {};
      return data.map((key, value) => MapEntry(key, value.toString()));
    } catch (_) {
      // The shop window must open even when the server is having a bad minute.
      return const {};
    }
  }

  // --- accounts -------------------------------------------------------------

  /// Creates the account and emails a code; [verifyCode] turns it into a session.
  Future<CodeChallenge> signup({
    required String fullName,
    required String email,
    required String password,
    String? workspaceName,
    String? contactNumber,
    String accountType = 'couple',
    String? organizationName,
  }) async {
    final data =
        await _send(
              'POST',
              '/platform/auth/signup',
              auth: false,
              body: {
                'fullName': fullName,
                'contactNumber': ?contactNumber,
                'email': email,
                'password': password,
                if (workspaceName != null && workspaceName.isNotEmpty)
                  'workspaceName': workspaceName,
                'accountType': accountType,
                if (organizationName != null && organizationName.isNotEmpty)
                  'organizationName': organizationName,
              },
            )
            as Map<String, dynamic>;
    return CodeChallenge.fromJson(data);
  }

  /// Checks the password and emails the sign-in code (the second step).
  Future<CodeChallenge?> login({
    required String email,
    required String password,
  }) async {
    final data =
        await _send(
              'POST',
              '/platform/auth/login',
              auth: false,
              body: {'email': email, 'password': password},
            )
            as Map<String, dynamic>;
    if (data['accessToken'] is String &&
        (data['accessToken'] as String).isNotEmpty) {
      await _adopt(data);
      return null;
    }
    return CodeChallenge.fromJson(data);
  }

  /// The emailed code for a sign-up or sign-in: stores and returns the session.
  Future<StudioUser> verifyCode(String challenge, String code) async {
    final data =
        await _send(
              'POST',
              '/platform/auth/verify-code',
              auth: false,
              body: {'challenge': challenge, 'code': code},
            )
            as Map<String, dynamic>;
    return _adopt(data);
  }

  /// Another copy of the code; returns the seconds before the next one is allowed.
  Future<int> resendCode(String challenge) async {
    final data =
        await _send(
              'POST',
              '/platform/auth/resend-code',
              auth: false,
              body: {'challenge': challenge},
            )
            as Map<String, dynamic>;
    return (data['resendInSeconds'] as num?)?.toInt() ?? 60;
  }

  /// Emails a 6-digit reset code. The answer looks the same for any address.
  Future<CodeChallenge> forgotPassword(String email) async {
    final data =
        await _send(
              'POST',
              '/platform/auth/forgot-password',
              auth: false,
              body: {'email': email},
            )
            as Map<String, dynamic>;
    return CodeChallenge.fromJson(data);
  }

  /// The emailed reset code plus the new password: sets it and signs in.
  Future<StudioUser> resetPasswordWithCode(
    String challenge,
    String code,
    String password,
  ) async {
    final data =
        await _send(
              'POST',
              '/platform/auth/reset-password-code',
              auth: false,
              body: {
                'challenge': challenge,
                'code': code,
                'password': password,
              },
            )
            as Map<String, dynamic>;
    return _adopt(data);
  }

  Future<void> resetPassword(String token, String password) async {
    await _send(
      'POST',
      '/platform/auth/reset-password/${Uri.encodeComponent(token)}',
      auth: false,
      body: {'password': password},
    );
  }

  /// Stores the token and identity a signup or login returned.
  Future<StudioUser> _adopt(Map<String, dynamic> data) async {
    final token = (data['accessToken'] ?? '').toString();
    if (token.isEmpty) {
      throw StudioException(tr('The server did not return a session.'));
    }
    final user = data['user'] as Map<String, dynamic>? ?? const {};
    final tenant = data['tenant'] as Map<String, dynamic>?;
    final organization = data['organization'] as Map<String, dynamic>?;

    // A password change answers with the user alone. Keep the workspace this
    // device already knows rather than signing the couple out of their wedding.
    final previous = StudioSession.user;
    final keepWorkspace = tenant == null &&
        organization == null &&
        previous != null &&
        previous.id == (user['id'] ?? '').toString();
    final account = StudioUser(
      id: (user['id'] ?? '').toString(),
      email: (user['email'] ?? '').toString(),
      fullName: (user['fullName'] ?? '').toString(),
      role: (user['role'] ?? 'owner').toString(),
      tenantId: keepWorkspace ? previous.tenantId : tenant?['id']?.toString(),
      tenantName:
          keepWorkspace ? previous.tenantName : tenant?['name']?.toString(),
      tenantSlug:
          keepWorkspace ? previous.tenantSlug : tenant?['slug']?.toString(),
      organizationName: keepWorkspace
          ? previous.organizationName
          : organization?['name']?.toString(),
      jobRole: user['jobRole']?.toString(),
    );
    await StudioSession.save(token, account);
    return account;
  }

  /// Permanently deletes the signed-in account. The password confirms it is
  /// really the owner; the caller clears the local session afterwards.
  Future<void> deleteAccount(String password) async {
    await _send('DELETE', '/platform/auth/me', body: {'password': password});
  }

  /// The dashboard's bootstrap call: account, workspace, package, guest code.
  Future<StudioAccount> me() async {
    final data =
        await _send('GET', '/platform/auth/me') as Map<String, dynamic>;
    final user = data['user'] as Map<String, dynamic>? ?? const {};
    final tenant = data['tenant'] as Map<String, dynamic>?;
    final organization = data['organization'] as Map<String, dynamic>?;
    final entitlement = data['entitlement'] as Map<String, dynamic>?;
    final dashboardAccess = data['dashboardAccess'] as Map<String, dynamic>?;

    final account = StudioUser(
      id: (user['id'] ?? '').toString(),
      email: (user['email'] ?? '').toString(),
      fullName: (user['fullName'] ?? '').toString(),
      role: (user['role'] ?? 'owner').toString(),
      tenantId: tenant?['id']?.toString(),
      tenantName: tenant?['name']?.toString(),
      tenantSlug: tenant?['slug']?.toString(),
      organizationName: organization?['name']?.toString(),
      jobRole: user['jobRole']?.toString(),
    );
    await StudioSession.updateUser(account);

    return StudioAccount(
      user: account,
      guestCode: data['guestCode']?.toString(),
      entitlement: entitlement == null
          ? null
          : Entitlement.fromJson(entitlement),
      dashboardAccess: dashboardAccess == null
          ? null
          : DashboardAccess.fromJson(dashboardAccess),
      weddingCount: (data['weddingCount'] as num?)?.toInt() ?? 0,
    );
  }

  /// Marks the first-visit 2-day free trial welcome popup as seen.
  Future<void> markTrialWelcomeSeen() async {
    await _send('POST', '/platform/auth/trial-welcome-seen');
  }

  // --- buying ---------------------------------------------------------------

  /// Starts a purchase and returns the hosted checkout to open.
  ///
  /// Nothing is unlocked here. The provider confirms the money — Stripe by
  /// webhook, PayPal by the capture [confirmCheckout] performs — and only then
  /// does the package switch on.
  Future<CheckoutSession> checkout({
    required String planKey,
    required String billingCycle,
    required String provider,
    String? tenantId,
  }) async {
    final data =
        await _send(
              'POST',
              '/billing/checkout',
              body: {
                'planKey': planKey,
                'billingCycle': billingCycle,
                'provider': provider,
                'tenantId': ?tenantId,
              },
            )
            as Map<String, dynamic>;
    return CheckoutSession(
      subscriptionId: (data['subscriptionId'] ?? '').toString(),
      provider: (data['provider'] ?? provider).toString(),
      redirectUrl: (data['redirectUrl'] ?? '').toString(),
      amount: (data['amount'] as num?)?.toInt() ?? 0,
      currency: (data['currency'] ?? 'EUR').toString(),
    );
  }

  /// Finishes a checkout after the buyer comes back from the browser.
  ///
  /// The website's completion page cannot do this for us: it runs in the
  /// browser, with the browser's session, and the buyer returns to the app
  /// instead. Naming the subscription lets the server capture a PayPal order
  /// or report what Stripe's webhook already recorded.
  Future<CheckoutOutcome> confirmCheckout(
    String subscriptionId, {
    String? tenantId,
  }) async {
    final data =
        await _send(
              'POST',
              '/billing/confirm',
              body: {'subscriptionId': subscriptionId, 'tenantId': ?tenantId},
            )
            as Map<String, dynamic>;
    final entitlement = data['entitlement'] as Map<String, dynamic>?;
    return CheckoutOutcome(
      status: (data['status'] ?? 'pending').toString(),
      entitlement: entitlement == null
          ? null
          : Entitlement.fromJson(entitlement),
    );
  }

  /// What a purchase costs today: the package price, less credit for the
  /// unused part of a package still running. Throws with the server's reason
  /// when the switch is refused (already on it, or worth less than what is left).
  Future<Quote> quote({
    required String planKey,
    required String billingCycle,
    String? tenantId,
  }) async {
    final query = Uri(
      queryParameters: {
        'planKey': planKey,
        'billingCycle': billingCycle,
        'tenantId': ?tenantId,
      },
    ).query;
    final data =
        await _send('GET', '/billing/quote?$query') as Map<String, dynamic>;
    return Quote.fromJson(data);
  }

  // --- notifications --------------------------------------------------------

  /// The signed-in user's inbox, newest first, with the unread count.
  Future<NotificationInbox> notifications() async {
    final data =
        await _send('GET', '/platform/notifications') as Map<String, dynamic>;
    return NotificationInbox.fromJson(data);
  }

  Future<void> markNotificationRead(String id) async {
    await _send('POST', '/platform/notifications/$id/read');
  }

  Future<void> markAllNotificationsRead() async {
    await _send('POST', '/platform/notifications/read-all');
  }

  /// Tells the server which phone to push to for the signed-in user.
  Future<void> registerDevice(String token, String platform) async {
    await _send(
      'POST',
      '/platform/notifications/devices',
      body: {'token': token, 'platform': platform},
    );
  }

  Future<void> removeDevice(String token) async {
    await _send(
      'POST',
      '/platform/notifications/devices/remove',
      body: {'token': token},
    );
  }

  /// Super-admin: send an announcement. Returns how many people received it.
  Future<int> sendAnnouncement({
    required String title,
    required String body,
    required String audience,
    String? target,
  }) async {
    final data =
        await _send(
              'POST',
              '/platform/notifications/admin/send',
              body: {
                'title': title,
                'body': body,
                'audience': audience,
                'target': ?target,
              },
            )
            as Map<String, dynamic>;
    return (data['recipients'] as num?)?.toInt() ?? 0;
  }

  Future<List<Payment>> payments({String? tenantId}) async {
    final path = tenantId == null
        ? '/billing/payments'
        : '/billing/payments?tenantId=${Uri.encodeComponent(tenantId)}';
    final data = await _send('GET', path) as List<dynamic>;
    return data
        .map((row) => Payment.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  /// Cancels at period end — access continues until the paid period runs out.
  Future<Entitlement> cancelSubscription({String? tenantId}) async {
    final data =
        await _send('POST', '/billing/cancel', body: {'tenantId': ?tenantId})
            as Map<String, dynamic>;
    return Entitlement.fromJson(data);
  }

  // --- private organizer / team conversations -------------------------------

  @override
  Future<List<TeamChatContact>> chatContacts() async =>
      (await _send('GET', '/platform/team-chat/contacts') as List<dynamic>)
          .map((row) => TeamChatContact.fromJson(row as Map<String, dynamic>))
          .toList();

  @override
  Future<TeamChatPage> chatMessages(String peerId, {String? before}) async {
    final query = before == null
        ? ''
        : '?${Uri(queryParameters: {'before': before}).query}';
    final data =
        await _send(
              'GET',
              '/platform/team-chat/${Uri.encodeComponent(peerId)}/messages$query',
            )
            as Map<String, dynamic>;
    return TeamChatPage.fromJson(data);
  }

  @override
  Future<TeamChatMessage> sendChatMessage(
    String peerId, {
    required String body,
    required String clientMessageId,
  }) async {
    final data =
        await _send(
              'POST',
              '/platform/team-chat/${Uri.encodeComponent(peerId)}/messages',
              body: {'body': body, 'clientMessageId': clientMessageId},
            )
            as Map<String, dynamic>;
    return TeamChatMessage.fromJson(data);
  }

  @override
  Future<void> readChatMessages(String peerId, String throughId) async {
    await _send(
      'POST',
      '/platform/team-chat/${Uri.encodeComponent(peerId)}/read',
      body: {'throughId': throughId},
    );
  }

  @override
  Future<List<TeamTask>> chatTasks(String peerId) async =>
      (await _send(
                'GET',
                '/platform/team-chat/${Uri.encodeComponent(peerId)}/tasks',
              )
              as List<dynamic>)
          .map((row) => TeamTask.fromJson(row as Map<String, dynamic>))
          .toList();

  @override
  Future<List<TaskWedding>> taskWeddings() async =>
      (await _send('GET', '/platform/team-chat/task-weddings') as List)
          .map((row) => TaskWedding.fromJson(row as Map<String, dynamic>))
          .toList();

  @override
  Future<TeamTask> createChatTask(
    String peerId, {
    required String title,
    required String clientTaskId,
    required String tenantId,
    required String dueAt,
  }) async => TeamTask.fromJson(
    await _send(
          'POST',
          '/platform/team-chat/${Uri.encodeComponent(peerId)}/tasks',
          body: {
            'title': title,
            'clientTaskId': clientTaskId,
            'tenantId': tenantId,
            'dueAt': dueAt,
          },
        )
        as Map<String, dynamic>,
  );

  @override
  Future<TeamTask> completeChatTask(
    String peerId,
    String taskId,
  ) async => TeamTask.fromJson(
    await _send(
          'POST',
          '/platform/team-chat/${Uri.encodeComponent(peerId)}/tasks/${Uri.encodeComponent(taskId)}/complete',
        )
        as Map<String, dynamic>,
  );

  // --- an organiser's weddings ---------------------------------------------

  Future<List<Wedding>> weddings() async {
    final data = await _send('GET', '/platform/org/weddings') as List<dynamic>;
    return data
        .map((row) => Wedding.fromJson(row as Map<String, dynamic>))
        .toList();
  }

  Future<Wedding> createWedding({
    required String brideName,
    required String groomName,
    String? weddingDate,
    String? clientEmail,
  }) async {
    final data =
        await _send(
              'POST',
              '/platform/org/weddings',
              body: {
                'brideName': brideName,
                'groomName': groomName,
                if (weddingDate != null && weddingDate.isNotEmpty)
                  'weddingDate': weddingDate,
                if (clientEmail != null && clientEmail.isNotEmpty)
                  'clientEmail': clientEmail,
              },
            )
            as Map<String, dynamic>;
    return Wedding.fromJson(data);
  }
}

/// Something the customer needs told, in words they can act on. Every failure
/// from [PlatformApi] arrives as one of these, so a screen never has to guess
/// whether it is holding a socket error or a validation message.
/// What sign-up, sign-in and forgot-password answer with: a code was emailed,
/// and this challenge plus that code are exchanged for a session.
class CodeChallenge {
  const CodeChallenge({
    required this.purpose,
    required this.challenge,
    required this.email,
    required this.expiresInMinutes,
    required this.resendInSeconds,
    this.rejoined = false,
    this.welcomeBackMessage,
  });

  factory CodeChallenge.fromJson(Map<String, dynamic> json) {
    final challenge = (json['challenge'] ?? '').toString();
    if (challenge.isEmpty) {
      throw StudioException(
        tr('The server did not send a verification code.'),
      );
    }
    return CodeChallenge(
      purpose: (json['purpose'] ?? 'login').toString(),
      challenge: challenge,
      email: (json['email'] ?? '').toString(),
      expiresInMinutes: (json['expiresInMinutes'] as num?)?.toInt() ?? 10,
      resendInSeconds: (json['resendInSeconds'] as num?)?.toInt() ?? 60,
      rejoined: json['rejoined'] == true,
      welcomeBackMessage: json['welcomeBackMessage']?.toString(),
    );
  }

  /// 'signup', 'login' or 'reset'.
  final String purpose;
  final String challenge;

  /// The inbox the code went to, partly hidden ("ab***@gmx.co.uk").
  final String email;
  final int expiresInMinutes;
  final int resendInSeconds;
  final bool rejoined;
  final String? welcomeBackMessage;
}

class StudioException implements Exception {
  const StudioException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

class PaymentProviders {
  const PaymentProviders({required this.stripe, required this.paypal});

  final bool stripe;
  final bool paypal;

  bool get none => !stripe && !paypal;
}

/// One package on the pricing page.
class Plan {
  const Plan({
    required this.id,
    required this.key,
    required this.name,
    required this.tagline,
    required this.highlights,
    this.storageLimitBytes,
    this.trialStorageLimitBytes,
    required this.priceMonthly,
    required this.priceYearly,
    required this.priceLifetime,
    required this.currency,
    required this.featured,
    required this.features,
  });

  final String id;
  final String key;
  final String name;
  final String tagline;
  final List<String> highlights;
  final int? storageLimitBytes;
  final int? trialStorageLimitBytes;
  String get storageLabel => storageLimitBytes == null
      ? tr('Storage allowance to be confirmed')
      : trArgs('{0} GB storage per wedding', [storageLimitBytes! / 1000000000]);

  /// Prices are minor units (cents), as the server stores and the providers
  /// settle them. Formatting to a decimal is a display concern only.
  final int priceMonthly;
  final int priceYearly;
  final int priceLifetime;
  final String currency;
  final bool featured;

  /// `memories`, `website`, or both.
  final List<String> features;

  int priceFor(String cycle) => switch (cycle) {
    'monthly' => priceMonthly,
    'lifetime' => priceLifetime,
    _ => priceYearly,
  };

  /// "Save 17%" beside the yearly price, worked out rather than written down
  /// so it stays true after the platform owner changes a rate.
  String? get yearlySaving {
    if (priceMonthly <= 0 || priceYearly <= 0) return null;
    final fullYear = priceMonthly * 12;
    if (priceYearly >= fullYear) return null;
    return trArgs('Save {0}% vs monthly', [(((fullYear - priceYearly) / fullYear) * 100).round()]);
  }

  factory Plan.fromJson(Map<String, dynamic> json) => Plan(
    id: (json['id'] ?? '').toString(),
    key: (json['key'] ?? '').toString(),
    name: (json['name'] ?? '').toString(),
    tagline: (json['tagline'] ?? '').toString(),
    storageLimitBytes: (json['storageLimitBytes'] as num?)?.toInt(),
    trialStorageLimitBytes: (json['trialStorageLimitBytes'] as num?)?.toInt(),
    highlights: ((json['highlights'] as List<dynamic>?) ?? const [])
        .map((row) => row.toString())
        .toList(),
    priceMonthly: (json['priceMonthly'] as num?)?.toInt() ?? 0,
    priceYearly: (json['priceYearly'] as num?)?.toInt() ?? 0,
    priceLifetime: (json['priceLifetime'] as num?)?.toInt() ?? 0,
    currency: (json['currency'] ?? 'EUR').toString(),
    featured: json['featured'] == true,
    features: ((json['features'] as List<dynamic>?) ?? const [])
        .map((row) => row.toString())
        .toList(),
  );
}

/// What a workspace is allowed to do right now.
class Entitlement {
  const Entitlement({
    required this.planKey,
    required this.status,
    required this.billingCycle,
    required this.features,
    required this.isTrial,
    required this.expiresAt,
    required this.daysRemaining,
  });

  final String? planKey;

  /// `active`, `pending`, `cancelled`, `expired` or `none`.
  final String status;
  final String? billingCycle;
  final List<String> features;
  final bool isTrial;
  final DateTime? expiresAt;

  /// Whole days before access lapses; null on a lifetime package.
  final int? daysRemaining;

  bool get isActive => status == 'active' || status == 'cancelled';

  factory Entitlement.fromJson(Map<String, dynamic> json) => Entitlement(
    planKey: json['planKey']?.toString(),
    status: (json['status'] ?? 'none').toString(),
    billingCycle: json['billingCycle']?.toString(),
    features: ((json['features'] as List<dynamic>?) ?? const [])
        .map((row) => row.toString())
        .toList(),
    isTrial: json['isTrial'] == true,
    expiresAt: DateTime.tryParse((json['expiresAt'] ?? '').toString()),
    daysRemaining: (json['daysRemaining'] as num?)?.toInt(),
  );
}

class CheckoutSession {
  const CheckoutSession({
    required this.subscriptionId,
    required this.provider,
    required this.redirectUrl,
    required this.amount,
    required this.currency,
  });

  final String subscriptionId;
  final String provider;
  final String redirectUrl;
  final int amount;
  final String currency;
}

/// A price before checkout, in minor units (cents).
class Quote {
  const Quote({
    required this.price,
    required this.credit,
    required this.amount,
    required this.currency,
  });

  factory Quote.fromJson(Map<String, dynamic> json) => Quote(
    price: (json['price'] as num?)?.toInt() ?? 0,
    credit: (json['credit'] as num?)?.toInt() ?? 0,
    amount: (json['amount'] as num?)?.toInt() ?? 0,
    currency: (json['currency'] ?? 'EUR').toString(),
  );

  final int price;

  /// Unused value of the package still running, taken off [price].
  final int credit;

  /// What is charged today.
  final int amount;
  final String currency;
}

class AppNotification {
  const AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.createdAt,
    required this.read,
  });

  factory AppNotification.fromJson(Map<String, dynamic> json) =>
      AppNotification(
        id: (json['id'] ?? '').toString(),
        type: (json['type'] ?? 'announcement').toString(),
        title: (json['title'] ?? '').toString(),
        body: (json['body'] ?? '').toString(),
        createdAt:
            DateTime.tryParse(
              (json['createdAt'] ?? '').toString(),
            )?.toLocal() ??
            DateTime.now(),
        read: json['readAt'] != null,
      );

  final String id;

  /// `storage`, `expiry`, `billing` or `announcement`.
  final String type;
  final String title;
  final String body;
  final DateTime createdAt;
  final bool read;
}

class NotificationInbox {
  const NotificationInbox({required this.items, required this.unread});

  factory NotificationInbox.fromJson(Map<String, dynamic> json) =>
      NotificationInbox(
        items: (json['items'] as List<dynamic>? ?? const [])
            .map(
              (item) => AppNotification.fromJson(item as Map<String, dynamic>),
            )
            .toList(),
        unread: (json['unread'] as num?)?.toInt() ?? 0,
      );

  final List<AppNotification> items;
  final int unread;
}

class CheckoutOutcome {
  const CheckoutOutcome({required this.status, required this.entitlement});

  /// `paid`, `pending`, `failed` or `refunded` — the payment row's own state.
  final String status;
  final Entitlement? entitlement;

  bool get paid => status == 'paid';
}

class Payment {
  const Payment({
    required this.provider,
    required this.status,
    required this.planKey,
    required this.billingCycle,
    required this.amount,
    required this.currency,
    required this.paidAt,
    required this.createdAt,
  });

  final String provider;
  final String status;
  final String planKey;
  final String billingCycle;
  final int amount;
  final String currency;
  final DateTime? paidAt;
  final DateTime? createdAt;

  factory Payment.fromJson(Map<String, dynamic> json) => Payment(
    provider: (json['provider'] ?? '').toString(),
    status: (json['status'] ?? '').toString(),
    planKey: (json['planKey'] ?? '').toString(),
    billingCycle: (json['billingCycle'] ?? '').toString(),
    amount: (json['amount'] as num?)?.toInt() ?? 0,
    currency: (json['currency'] ?? 'EUR').toString(),
    paidAt: DateTime.tryParse((json['paidAt'] ?? '').toString()),
    createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()),
  );
}

/// One wedding as an organiser sees it in their list.
class Wedding {
  const Wedding({
    required this.id,
    required this.name,
    required this.slug,
    required this.guestCode,
    required this.planKey,
    required this.planStatus,
    required this.isTrial,
  });

  final String id;
  final String name;
  final String slug;
  final String? guestCode;
  final String? planKey;
  final String? planStatus;
  final bool isTrial;

  factory Wedding.fromJson(Map<String, dynamic> json) {
    final plan = json['plan'] as Map<String, dynamic>?;
    return Wedding(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      guestCode: json['guestCode']?.toString(),
      planKey: plan?['key']?.toString(),
      planStatus: plan?['status']?.toString(),
      isTrial: plan?['isTrial'] == true,
    );
  }
}

/// Server-driven 2-day free trial welcome & expiry lock state for dashboards.
class DashboardAccess {
  const DashboardAccess({
    required this.locked,
    required this.showWelcome,
    required this.isTrial,
    required this.hasPaidPackage,
    required this.trialDays,
    required this.expiresAt,
    required this.daysRemaining,
    required this.hoursRemaining,
    required this.canPurchase,
  });

  final bool locked;
  final bool showWelcome;
  final bool isTrial;
  final bool hasPaidPackage;
  final int trialDays;
  final DateTime? expiresAt;
  final int? daysRemaining;
  final int? hoursRemaining;
  final bool canPurchase;

  factory DashboardAccess.fromJson(Map<String, dynamic> json) {
    return DashboardAccess(
      locked: json['locked'] == true,
      showWelcome: json['showWelcome'] == true,
      isTrial: json['isTrial'] == true,
      hasPaidPackage: json['hasPaidPackage'] == true,
      trialDays: (json['trialDays'] as num?)?.toInt() ?? 2,
      expiresAt: json['expiresAt'] == null
          ? null
          : DateTime.tryParse(json['expiresAt'].toString()),
      daysRemaining: (json['daysRemaining'] as num?)?.toInt(),
      hoursRemaining: (json['hoursRemaining'] as num?)?.toInt(),
      canPurchase: json['canPurchase'] == true,
    );
  }
}

/// The bootstrap read: the account, its workspace and what it has paid for.
class StudioAccount {
  const StudioAccount({
    required this.user,
    required this.guestCode,
    required this.entitlement,
    this.dashboardAccess,
    required this.weddingCount,
  });

  final StudioUser user;

  /// The code this wedding's guests type to get in. Null for an organiser,
  /// who has no workspace of their own.
  final String? guestCode;
  final Entitlement? entitlement;
  final DashboardAccess? dashboardAccess;
  final int weddingCount;
}

/// Money, in the same shape the website prints it: the minor units the server
/// stores, rendered with the currency's own symbol where there is one.
String formatMoney(int minorUnits, String currency) {
  final amount = minorUnits / 100;
  final text = amount == amount.roundToDouble()
      ? amount.toStringAsFixed(0)
      : amount.toStringAsFixed(2);
  final symbol = switch (currency.toUpperCase()) {
    'EUR' => '€',
    'USD' => '\$',
    'GBP' => '£',
    _ => '',
  };
  return symbol.isEmpty ? '$text ${currency.toUpperCase()}' : '$symbol$text';
}
