import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/models/wedding_models.dart';
import 'package:weddingapp/services/api_service.dart';

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await AppConfig.setTenant('anna-janis', name: 'Anna & Jānis');
  });

  test('a signed-in organiser opens the wedding without a code', () async {
    late http.Request sent;
    final api = ApiService.forTesting(
      MockClient((r) async {
        sent = r;
        return http.Response(
          jsonEncode({
            'accessToken': 'site-token',
            'user': {'sub': 'Riga Weddings', 'role': 'organizer'},
          }),
          201,
        );
      }),
    );
    final admin = await api.siteSession('platform-token');
    expect(sent.url.path, endsWith('/auth/site-session'));
    expect(sent.headers['Authorization'], 'Bearer platform-token');
    expect(sent.headers['X-Tenant'], 'anna-janis');
    expect(sent.body, isEmpty, reason: 'no code is sent');
    expect(admin?.role, UserRole.organizer);
    expect(admin?.name, 'Riga Weddings');
  });

  test('no login on the wedding falls back to the code screen', () async {
    final api = ApiService.forTesting(
      MockClient((_) async => http.Response('{"message":"no login"}', 401)),
    );
    expect(await api.siteSession('platform-token'), isNull);
  });
}
