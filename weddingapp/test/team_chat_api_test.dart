import 'dart:async';
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/app_config.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/models/team_chat_models.dart';
import 'package:weddingapp/services/platform_api.dart';

const user = StudioUser(
  id: 'owner',
  email: 'owner@example.invalid',
  fullName: 'Organizer',
  role: 'organizer_owner',
);
Map<String, dynamic> messageJson({String? readAt}) => {
  'id': 'message-1',
  'senderId': 'owner',
  'recipientId': 'planner',
  'body': 'The schedule is ready.',
  'createdAt': '2026-10-25T10:00:00.000Z',
  'readAt': readAt,
};
void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await StudioSession.save('test-token', user);
    await AppConfig.setApiBaseUrl('http://localhost:4000/api');
  });
  tearDown(StudioSession.clear);

  test(
    'mobile contacts use the platform session, server roles and unread counts',
    () async {
      final api = PlatformApi.forTesting(
        MockClient((request) async {
          expect(request.url.path, '/api/platform/team-chat/contacts');
          expect(request.headers['Authorization'], 'Bearer test-token');
          expect(request.headers.containsKey('X-Tenant'), isFalse);
          return http.Response(
            jsonEncode([
              {
                'id': 'planner',
                'fullName': 'Maya Khan',
                'email': 'maya@example.invalid',
                'role': 'organizer_staff',
                'jobRole': 'wedding_planner',
                'unreadCount': 3,
                'lastMessage': messageJson(),
              },
            ]),
            200,
          );
        }),
      );
      final contacts = await api.chatContacts();
      expect(contacts.single.roleLabel, 'Wedding planner');
      expect(contacts.single.unreadCount, 3);
      expect(contacts.single.lastMessage!.body, 'The schedule is ready.');
    },
  );
  test(
    'history, send retries and read receipts use the same endpoints and IDs as web',
    () async {
      final sentId = newTeamMessageId();
      final paths = <String>[];
      final api = PlatformApi.forTesting(
        MockClient((request) async {
          paths.add(request.url.path);
          if (request.method == 'GET') {
            expect(request.url.queryParameters['before'], 'older-id');
            return http.Response(
              jsonEncode({
                'messages': [messageJson()],
                'hasMore': true,
              }),
              200,
            );
          }
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          if (request.url.path.endsWith('/read')) {
            expect(body, {'throughId': 'message-1'});
            return http.Response('{"read":true}', 201);
          }
          expect(body, {
            'body': 'The schedule is ready.',
            'clientMessageId': sentId,
          });
          expect(body.containsKey('senderId'), isFalse);
          return http.Response(jsonEncode(messageJson()), 201);
        }),
      );
      final page = await api.chatMessages('planner', before: 'older-id');
      expect(page.hasMore, isTrue);
      final result = await api.sendChatMessage(
        'planner',
        body: 'The schedule is ready.',
        clientMessageId: sentId,
      );
      await api.readChatMessages('planner', result.id);
      expect(paths, [
        '/api/platform/team-chat/planner/messages',
        '/api/platform/team-chat/planner/messages',
        '/api/platform/team-chat/planner/read',
      ]);
    },
  );
  test(
    'an expired session clears mobile account and exposes the API status',
    () async {
      final api = PlatformApi.forTesting(
        MockClient(
          (_) async => http.Response('{"message":"Session expired"}', 401),
        ),
      );
      await expectLater(
        api.chatContacts(),
        throwsA(
          isA<StudioException>().having((e) => e.statusCode, 'status', 401),
        ),
      );
      expect(StudioSession.isSignedIn, isFalse);
    },
  );
  test(
    'an old in-flight unauthorized response cannot sign out a different login',
    () async {
      final reply = Completer<http.Response>();
      final started = Completer<void>();
      final api = PlatformApi.forTesting(
        MockClient((_) {
          started.complete();
          return reply.future;
        }),
      );
      final pending = api.chatContacts();
      final failure = expectLater(pending, throwsA(isA<StudioException>()));
      await started.future;
      await StudioSession.save(
        'new-token',
        const StudioUser(
          id: 'new-owner',
          email: 'new@example.invalid',
          fullName: 'New organizer',
          role: 'organizer_owner',
        ),
      );
      reply.complete(http.Response('{"message":"Old session expired"}', 401));
      await failure;
      expect(StudioSession.user!.id, 'new-owner');
      expect(StudioSession.token, 'new-token');
    },
  );
  test(
    'all job roles have mobile labels and send UUIDs are unique v4 references',
    () {
      expect(
        teamChatRoleLabels.values,
        containsAll([
          'Wedding planner',
          'Wedding decorator',
          'Bridal assistance',
          'Ceremony coordinator',
          'Wedding photographer',
          'Other',
        ]),
      );
      final ids = List.generate(100, (_) => newTeamMessageId());
      expect(ids.toSet().length, 100);
      for (final id in ids) {
        expect(
          id,
          matches(
            RegExp(
              r'^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$',
            ),
          ),
        );
      }
    },
  );
  test(
    'polling merges read receipts without dropping older messages or duplicating sends',
    () {
      final first = TeamChatMessage.fromJson(messageJson());
      final older = TeamChatMessage(
        id: 'older',
        senderId: 'planner',
        recipientId: 'owner',
        body: 'Earlier',
        createdAt: first.createdAt.subtract(const Duration(minutes: 1)),
      );
      final seen = TeamChatMessage.fromJson(
        messageJson(readAt: '2026-10-25T10:01:00Z'),
      );
      final merged = mergeTeamMessages([older, first], [seen, seen]);
      expect(merged.map((m) => m.id), ['older', 'message-1']);
      expect(merged.last.readAt, isNotNull);
    },
  );
}
