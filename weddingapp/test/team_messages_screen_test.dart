import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weddingapp/config/studio_session.dart';
import 'package:weddingapp/models/team_chat_models.dart';
import 'package:weddingapp/screens/studio/team_messages_screen.dart';
import 'package:weddingapp/services/platform_api.dart';
import 'package:weddingapp/services/team_chat_api.dart';

const owner = StudioUser(
  id: 'owner',
  email: 'owner@example.invalid',
  fullName: 'Sarah Ahmed',
  role: 'organizer_owner',
);
const planner = TeamChatContact(
  id: 'planner',
  fullName: 'Maya Khan',
  email: 'maya@example.invalid',
  role: 'organizer_staff',
  jobRole: 'wedding_planner',
  unreadCount: 2,
);
const photographer = TeamChatContact(
  id: 'photographer',
  fullName: 'Daniel James',
  email: 'daniel@example.invalid',
  role: 'organizer_staff',
  jobRole: 'wedding_photographer',
);
TeamChatMessage incoming(String id, String text, int minute) => TeamChatMessage(
  id: id,
  senderId: 'planner',
  recipientId: 'owner',
  body: text,
  createdAt: DateTime.utc(2026, 10, 25, 10, minute),
);

class FakeChatApi implements TeamChatApi {
  List<TeamChatContact> contacts = [planner, photographer];
  List<TeamChatMessage> messages = [];
  final sentIds = <String>[], readIds = <String>[], beforeIds = <String>[];
  int historyCalls = 0, contactCalls = 0;
  bool failSend = false, paged = false;
  Completer<List<TeamChatContact>>? pendingContacts;
  @override
  Future<List<TeamChatContact>> chatContacts() async {
    contactCalls++;
    return pendingContacts == null ? contacts : pendingContacts!.future;
  }

  @override
  Future<TeamChatPage> chatMessages(String peerId, {String? before}) async {
    historyCalls++;
    if (before != null) {
      beforeIds.add(before);
      return TeamChatPage(messages: messages.take(2).toList(), hasMore: false);
    }
    return TeamChatPage(
      messages: paged ? messages.skip(1).toList() : [...messages],
      hasMore: paged,
    );
  }

  @override
  Future<TeamChatMessage> sendChatMessage(
    String peerId, {
    required String body,
    required String clientMessageId,
  }) async {
    sentIds.add(clientMessageId);
    if (failSend) {
      failSend = false;
      throw const StudioException('Connection lost. Try again.');
    }
    final message = TeamChatMessage(
      id: clientMessageId,
      senderId: 'owner',
      recipientId: peerId,
      body: body,
      createdAt: DateTime.utc(2026, 10, 25, 11),
    );
    messages.add(message);
    return message;
  }

  @override
  Future<void> readChatMessages(String peerId, String throughId) async {
    readIds.add(throughId);
  }
}

Future<void> open(WidgetTester tester, Widget screen) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(() {
    tester.view.resetPhysicalSize();
    tester.view.resetDevicePixelRatio();
  });
  tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
  await tester.pumpWidget(MaterialApp(home: screen));
  await tester.pumpAndSettle();
  addTearDown(() async {
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await StudioSession.save('token', owner);
  });
  tearDown(StudioSession.clear);

  testWidgets(
    'native contacts show roles and unread counts and open the selected chat',
    (tester) async {
      final semantics = tester.ensureSemantics();
      final api = FakeChatApi();
      await open(tester, TeamMessagesScreen(api: api));
      expect(find.text('Wedding planner'), findsOneWidget);
      expect(find.text('Wedding photographer'), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp('2 unread messages')), findsWidgets);
      semantics.dispose();
      await tester.enterText(
        find.byKey(const ValueKey('chat-search')),
        'photographer',
      );
      await tester.pump();
      expect(find.text('Daniel James'), findsOneWidget);
      expect(find.text('Maya Khan'), findsNothing);
      await tester.enterText(find.byKey(const ValueKey('chat-search')), '');
      await tester.pump();
      await tester.tap(find.byKey(const ValueKey('chat-contact-planner')));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('chat-draft')), findsOneWidget);
      expect(find.text('Wedding planner'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'mobile sends and receives through the shared chat client and marks messages read',
    (tester) async {
      final api = FakeChatApi()
        ..messages = [incoming('one', 'The ceremony starts at 4 PM.', 0)];
      await open(tester, TeamConversationScreen(peer: planner, api: api));
      expect(find.text('The ceremony starts at 4 PM.'), findsOneWidget);
      expect(api.readIds, ['one']);
      await tester.enterText(
        find.byKey(const ValueKey('chat-draft')),
        'Thanks, see you there!',
      );
      await tester.pump();
      await tester.tap(find.byKey(const ValueKey('chat-send')));
      await tester.pumpAndSettle();
      expect(find.text('Thanks, see you there!'), findsOneWidget);
      expect(api.sentIds.length, 1);
      expect(
        tester
            .widget<TextField>(find.byKey(const ValueKey('chat-draft')))
            .controller!
            .text,
        isEmpty,
      );
      api.messages.add(incoming('two', 'I will bring the final timeline.', 2));
      await tester.pump(const Duration(seconds: 3));
      await tester.pumpAndSettle();
      expect(find.text('I will bring the final timeline.'), findsOneWidget);
      expect(api.readIds.last, 'two');
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'failed sends preserve the draft and reuse the same duplicate-safe reference on retry',
    (tester) async {
      final api = FakeChatApi()..failSend = true;
      await open(tester, TeamConversationScreen(peer: planner, api: api));
      await tester.enterText(
        find.byKey(const ValueKey('chat-draft')),
        'Please confirm the flowers.',
      );
      await tester.pump();
      await tester.tap(find.byKey(const ValueKey('chat-send')));
      await tester.pumpAndSettle();
      expect(find.text('Connection lost. Try again.'), findsOneWidget);
      expect(
        tester
            .widget<TextField>(find.byKey(const ValueKey('chat-draft')))
            .controller!
            .text,
        'Please confirm the flowers.',
      );
      await tester.pump();
      await tester.tap(find.byKey(const ValueKey('chat-send')));
      await tester.pumpAndSettle();
      expect(api.sentIds.length, 2);
      expect(api.sentIds[0], api.sentIds[1]);
      expect(
        api.messages
            .where((m) => m.body == 'Please confirm the flowers.')
            .length,
        1,
      );
    },
  );
  testWidgets('earlier history is paged without duplicate messages', (
    tester,
  ) async {
    final api = FakeChatApi()
      ..paged = true
      ..messages = [
        incoming('one', 'Earlier detail', 0),
        incoming('two', 'Middle detail', 1),
        incoming('three', 'Latest detail', 2),
      ];
    await open(tester, TeamConversationScreen(peer: planner, api: api));
    await tester.tap(find.byKey(const ValueKey('chat-older')));
    await tester.pumpAndSettle();
    expect(api.beforeIds, ['two']);
    expect(find.text('Earlier detail'), findsOneWidget);
    expect(find.text('Middle detail'), findsOneWidget);
    expect(find.byKey(const ValueKey('chat-older')), findsNothing);
  });
  testWidgets(
    'backgrounding the app pauses network polling and resumes on foreground',
    (tester) async {
      final api = FakeChatApi();
      await open(tester, TeamConversationScreen(peer: planner, api: api));
      final count = api.historyCalls;
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await tester.pump(const Duration(seconds: 9));
      expect(api.historyCalls, count);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(api.historyCalls, greaterThan(count));
    },
  );
  testWidgets(
    'switching accounts hides a conversation and blocks an old in-flight contact response',
    (tester) async {
      final api = FakeChatApi()
        ..pendingContacts = Completer<List<TeamChatContact>>();
      await tester.pumpWidget(MaterialApp(home: TeamMessagesScreen(api: api)));
      await tester.pump();
      await StudioSession.save(
        'other-token',
        const StudioUser(
          id: 'other',
          email: 'other@example.invalid',
          fullName: 'Other organizer',
          role: 'organizer_owner',
        ),
      );
      api.pendingContacts!.complete([planner]);
      await tester.pumpAndSettle();
      expect(find.text('Sign in to your team account'), findsOneWidget);
      expect(find.text('Maya Khan'), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    },
  );
}
